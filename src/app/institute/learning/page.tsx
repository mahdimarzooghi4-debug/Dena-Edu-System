import Link from "next/link";
import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { z } from "zod";
import { getInstituteEnrollmentProfile, getInstituteStudents } from "@/server/institute/students";
import { buttonClassName } from "../../../components/ui/button";
import { Card } from "../../../components/ui/card";
import { getServerAccessContext } from "../../../server/access/actor";
import { getInstituteDashboardCourses } from "../../../server/institute/dashboard";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  title: "آمادگی آموزشی دوره‌ها | دنا", robots: { index: false, follow: false },
};

const supervisionLabels = {
  requested: "در انتظار تصمیم مؤسسه",
  approved: "نظارت دوره تأیید شده",
  revoked: "نظارت رد یا لغو شده",
} as const;
const publicationLabels = {
  draft: "پیش‌نویس", published: "منتشرشده", archived: "بایگانی‌شده",
} as const;
const practiceLabels = {
  not_created: "ثبت نشده", pending: "در انتظار بازبینی",
  approved: "تأییدشده برای نمایش", rejected: "ردشده و پنهان",
} as const;
const fa = (value: number) => value.toLocaleString("fa-IR");

export default async function InstituteLearningPage({ searchParams }: {
  searchParams: Promise<{ enrollmentId?: string | string[]; query?: string | string[]; cursor?: string | string[] }>;
}) {
  if (!process.env.DATABASE_URL || !process.env.BETTER_AUTH_SECRET ||
      !process.env.BETTER_AUTH_URL) redirect("/login");
  const actor = await getServerAccessContext();
  if (!actor) redirect("/login");
  const instituteIds = [...new Set(actor.memberships.flatMap((item) =>
    item.role === "institute" ? [item.instituteId] : []))];
  if (!instituteIds.length) notFound();

  const { enrollmentId, query: rawQuery, cursor } = await searchParams;
  if (Array.isArray(enrollmentId) || Array.isArray(rawQuery) || Array.isArray(cursor)) notFound();
  const query = rawQuery?.trim() ?? "";
  if (query.length > 200 || (enrollmentId && !z.uuid().safeParse(enrollmentId).success) ||
      (cursor && !z.uuid().safeParse(cursor).success)) notFound();
  const [{ courses, hasMore }, directory, profile] = await Promise.all([
    getInstituteDashboardCourses(actor.userId, instituteIds),
    getInstituteStudents(actor.userId, instituteIds, { query, cursor, status: "active" }),
    enrollmentId ? getInstituteEnrollmentProfile(actor.userId, instituteIds, enrollmentId) : null,
  ]);
  if (enrollmentId && !profile) notFound();
  const growth = profile?.growth;
  const href = (selected?: string, next?: string) => {
    const params = new URLSearchParams();
    if (query) params.set("query", query);
    if (selected) params.set("enrollmentId", selected);
    if (next) params.set("cursor", next);
    return "/institute/learning" + (params.size ? "?" + params.toString() : "") + "#student-learning";
  };
  const pendingSupervision = courses.filter((course) =>
    course.supervisionStatus === "requested").length;
  const supervised = courses.filter((course) =>
    course.supervisionStatus === "approved").length;
  const pendingPractice = courses.filter((course) =>
    course.supervisionStatus === "approved" &&
    course.practiceReviewStatus === "pending").length;
  const pendingAssessments = courses.filter((course) =>
    course.supervisionStatus === "approved")
    .reduce((total, course) => total + course.learningAssessmentReviews.pending, 0);
  const readyVideos = courses.reduce((total, course) => total + course.readyVideos, 0);

  return (
    <main id="main-content" dir="rtl" className="min-h-screen bg-[#f8f7fc]">
      <header className="flex min-h-[72px] flex-wrap items-center justify-between gap-4 border-b border-dena-border bg-white px-5 py-4 md:px-8">
      <h1 className="text-xl font-extrabold text-dena-deep">آمادگی آموزشی دوره‌ها</h1>
      <Link href="/account" className="rounded-lg border border-dena-border bg-dena-bg px-4 py-2 text-sm font-bold text-dena-brand">حساب من</Link>
    </header>
    <div className="space-y-6 p-5 md:p-8">
        <Link href="/institute" className="text-sm font-bold text-dena-brand hover:underline">بازگشت به خانهٔ مؤسسه</Link>
      <section className="rounded-xl border border-dena-border bg-white p-5">
        <p className="text-sm font-bold text-dena-brand">پایش محتوای آموزشی</p>
        <h2 className="mt-2 text-lg font-extrabold text-dena-deep">پایش وضعیت دوره‌ها و فعالیت ثبت‌شده</h2>
        <p className="mt-2 max-w-3xl text-sm leading-8 text-dena-muted">
          این صفحه وضعیت نظارت، محتوای آماده و صف بازبینی را در محدودهٔ عضویت مؤسسه نشان می‌دهد. فعالیت ثبت‌شده فقط برای ثبت‌نام مجاز انتخاب‌شده نمایش داده می‌شود و نتیجهٔ یادگیری نیست.
        </p>
      </section>
      <nav aria-label="بخش‌های پنل مؤسسه" className="flex flex-wrap gap-2">
        <Link href="/institute" className={buttonClassName("secondary")}>خانهٔ مؤسسه</Link>
        <Link href="/institute/courses" className={buttonClassName("secondary")}>دوره‌ها</Link>
        <Link href="/institute/assessments" className={buttonClassName("secondary")}>صف بازبینی</Link>
        <Link href="/institute/learning" className={buttonClassName()}>آمادگی آموزشی</Link>
      </nav>
      <section id="student-learning" aria-labelledby="student-learning-title" className="space-y-4 rounded-2xl border border-dena-border bg-white p-5 md:p-6">
        <h2 id="student-learning-title" className="text-xl font-extrabold">مسیر رشد ثبت‌شده دانش‌آموزان</h2>
        <p className="text-sm leading-7 text-dena-muted">ابتدا یک ثبت‌نام فعال در دوره تحت نظارت تأییدشده انتخاب کنید. این نما فعالیت ثبت‌شده را نشان می‌دهد، نه نتیجه یادگیری یا تشخیص افت و بازیابی.</p>
        <form action="/institute/learning" method="get" role="search" className="flex flex-wrap items-end gap-3">
          <div className="min-w-0 basis-full sm:basis-[220px] sm:flex-1">
            <label htmlFor="learning-student-query" className="block text-sm font-bold">جست‌وجو نام دانش‌آموز</label>
            <input id="learning-student-query" name="query" type="search" maxLength={200} defaultValue={query} className="mt-2 min-h-11 w-full rounded-lg border border-dena-border px-3" />
          </div>
          <button type="submit" className={buttonClassName("secondary")}>جست‌وجو</button>
          <Link href="/institute/learning" className={buttonClassName("outline")}>پاک‌کردن انتخاب</Link>
        </form>
        {directory.rows.length ? <ul aria-label="ثبت‌نام‌های فعال" className="grid gap-2 sm:grid-cols-2">
          {directory.rows.map((row) => <li key={row.enrollmentId}>
            <Link href={href(row.enrollmentId, cursor)} aria-current={row.enrollmentId === enrollmentId ? "true" : undefined}
              className="block rounded-lg border border-dena-border p-3 text-sm hover:bg-dena-bg">
              <span className="block font-bold text-dena-brand">{row.name}</span>
              <span className="block mt-1 text-dena-muted">{row.courseTitle}</span>
            </Link>
          </li>)}
        </ul> : <p className="text-sm text-dena-muted">ثبت‌نام فعالی در این محدوده پیدا نشد.</p>}
        <nav aria-label="صفحه‌بندی ثبت‌نام‌ها" className="flex flex-wrap gap-2">
          {cursor && <Link href={href(enrollmentId)} className={buttonClassName("secondary")}>صفحه نخست</Link>}
          {directory.nextCursor && <Link href={href(enrollmentId, directory.nextCursor)} className={buttonClassName("secondary")}>صفحه بعد</Link>}
        </nav>
        <p className="text-xs text-dena-muted">حداکثر ۲۰ ثبت‌نام در هر صفحه.</p>
        {profile ? <section aria-label="مسیر ثبت‌نام انتخاب‌شده" className="space-y-4 rounded-xl border border-dena-border bg-dena-bg p-4">
          <h3 className="text-lg font-extrabold">{profile.name} — {profile.courseTitle}</h3>
          <Link href={`/institute/students/enrollments/${enrollmentId}`} className="text-sm font-bold text-dena-brand hover:underline">مشاهده پرونده همین ثبت‌نام</Link>
          {growth ? <>
            <h4 className="font-bold">وضعیت فعلی علامت‌های تکمیل</h4>
            <p className="text-sm">{fa(growth.marked)} از {fa(growth.ready)} جلسه آماده به انتخاب دانش‌آموز علامت تکمیل دارد.</p>
            {growth.ready > 0 && <div role="progressbar" aria-label="نسبت علامت‌های تکمیل جلسات آماده"
              aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(growth.marked / growth.ready * 100)}
              className="h-3 overflow-hidden rounded-full bg-white"><div className="h-full rounded-full bg-dena-brand" style={{ width: Math.round(growth.marked / growth.ready * 100) + "%" }}/></div>}
            <h4 className="font-bold">فعالیت‌های ثبت‌شده اخیر</h4>
            {growth.activities.length ? <ol className="divide-y divide-dena-border">
              {growth.activities.map((activity) => <li key={activity.kind + activity.id} className="flex flex-wrap justify-between gap-3 py-3 text-sm">
                <span>{activity.kind === "video" ? "ثبت علامت تکمیل جلسه" : "ارسال ارزیابی یادگیری"}: {activity.title}</span>
                <time dateTime={activity.occurredAt.toISOString()} className="text-xs text-dena-muted">{new Intl.DateTimeFormat("fa-IR", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Tehran" }).format(activity.occurredAt)}</time>
              </li>)}
            </ol> : <p className="text-sm text-dena-muted">فعالیتی در این محدوده ثبت نشده است.</p>}
            <p className="text-xs leading-7 text-dena-muted">حداکثر ۱۰ مورد اخیر؛ علامت تکمیل خوداظهاری است. درصد تاریخی رشد، نمره، پاسخ و یادداشت خصوصی نمایش داده نمی‌شود.</p>
          </> : <p className="text-sm">پس از لغو ثبت‌نام، گزارش رشد نمایش داده نمی‌شود.</p>}
        </section> : <p className="text-sm text-dena-muted">برای نمایش فعالیت‌ها، ثبت‌نام موردنظر را انتخاب کنید.</p>}
      </section>
      <section aria-label="وضعیت دوره‌ها" className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <Metric label="دوره‌های بررسی‌شده" value={courses.length} />
        <Metric label="نظارت تأییدشده" value={supervised} />
        <Metric label="در انتظار تصمیم نظارت" value={pendingSupervision} />
        <Metric label="دوره با تمرین در صف بازبینی" value={pendingPractice} />
        <Metric label="ارزیابی در صف بازبینی" value={pendingAssessments} />
        <Metric label="ویدئوی آماده در همین فهرست" value={readyVideos} />
      </section>
      {courses.length === 0 ? (
        <Card className="space-y-3">
          <h2 className="text-lg font-extrabold">دوره‌ای برای پایش ثبت نشده است</h2>
          <p className="text-sm leading-8 text-dena-muted">
            پس از درخواست نظارت دوره، وضعیت آن در اینجا نمایش داده می‌شود.
          </p>
          <Link href="/institute/providers" className={buttonClassName("secondary")}>بررسی درخواست‌های نظارت</Link>
        </Card>
      ) : (
        <section aria-labelledby="institute-learning-courses" className="space-y-4">
          <h2 id="institute-learning-courses" className="text-xl font-extrabold">وضعیت محتوا و بازبینی هر دوره</h2>
          <ul className="grid gap-4 md:grid-cols-2">
            {courses.map((course) => (
              <li key={course.courseId} className="space-y-3 rounded-2xl border border-dena-border bg-white p-5">
                <h3 className="text-lg font-extrabold leading-8">{course.title}</h3>
                <p className="text-sm text-dena-muted">نظارت: {supervisionLabels[course.supervisionStatus]}</p>
                <p className="text-sm text-dena-muted">انتشار: {publicationLabels[course.publicationStatus]}</p>
                <p className="text-sm text-dena-muted">ویدئوهای آماده: {fa(course.readyVideos)}</p>
                <p className="text-sm text-dena-muted">سؤال تمرینی: {practiceLabels[course.practiceReviewStatus]}</p>
                <p className="text-sm text-dena-muted">ارزیابی در انتظار بازبینی: {fa(course.learningAssessmentReviews.pending)}</p>
                <Link href={`/institute/courses/${course.courseId}`} className={buttonClassName("secondary")}>جزئیات همین دوره</Link>
              </li>
            ))}
          </ul>
          {hasMore && <p className="text-xs leading-6 text-dena-muted">این نما ۲۰ دورهٔ اخیر را پوشش می‌دهد؛ آمار و کارت‌ها به همین محدوده محدودند.</p>}
        </section>
      )}
      <Card className="space-y-2">
        <h2 className="font-extrabold">مرز گزارش یادگیری</h2>
        <p className="text-sm leading-7 text-dena-muted">
          شاخص نتیجهٔ آموزشی برای نقش مؤسسه هنوز تعریف و تأیید نشده است؛ آمادگی محتوا و صف کار از فعالیت ثبت‌شده دانش‌آموز جدا هستند و هیچ‌یک به‌تنهایی نتیجه یادگیری را اثبات نمی‌کنند.
        </p>
      </Card>
      </div>
    </main>
  );
}

function Metric({ label, value }: { label: string; value: number }) {
  return <Card className="space-y-2"><p className="text-sm text-dena-muted">{label}</p><p className="text-3xl font-extrabold text-dena-brand">{fa(value)}</p></Card>;
}
