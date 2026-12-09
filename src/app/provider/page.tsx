import Link from "next/link";
import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { Card } from "../../components/ui/card";
import { buttonClassName } from "../../components/ui/button";
import { SectionHeading } from "../../components/ui/section-heading";
import { getServerAccessContext } from "../../server/access/actor";
import { getProviderProfile } from "../../server/provider/profile";
import { getProviderMetrics } from "../../server/provider/metrics";
import { getProviderDashboardCourses } from "../../server/provider/dashboard";
import { getProviderCollaborations } from "../../server/provider/collaborations";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  title: "خانه ارائه‌دهنده | دنا",
  robots: { index: false, follow: false },
};

const supervisionLabels = {
  requested: "در انتظار بررسی مؤسسه",
  approved: "تأیید نظارت همین دوره",
  revoked: "رد یا لغو نظارت",
} as const;

const publicationLabels = {
  draft: "پیش‌نویس",
  published: "منتشرشده",
  archived: "بایگانی‌شده",
} as const;

const practiceLabels = {
  not_created: "ثبت نشده",
  pending: "در انتظار بررسی مستقل مؤسسه",
  approved: "تأییدشده برای نمایش به دانش‌آموز",
  rejected: "ردشده و از دانش‌آموز پنهان",
} as const;

const assessmentStatusLabels = {
  pending: "در انتظار بررسی",
  approved: "تأییدشده",
  rejected: "ردشده",
} as const;
const collaborationStatusLabels = {
  requested: "در انتظار تصمیم مؤسسه",
  awaiting_dena: "در انتظار بررسی نهایی دنا",
  approved: "همکاری تأیید شده تحت نظارت",
  institute_rejected: "درخواست توسط مؤسسه رد شده",
  dena_rejected: "درخواست در بررسی نهایی رد شده",
  withdrawn: "درخواست پس گرفته شده",
} as const;

export default async function ProviderHomePage() {
  if (!process.env.DATABASE_URL || !process.env.BETTER_AUTH_SECRET ||
      !process.env.BETTER_AUTH_URL) redirect("/login");
  const actor = await getServerAccessContext();
  if (!actor) redirect("/login");
  const providerIds = [...new Set(actor.memberships.flatMap((entry) =>
    entry.role === "provider" ? [entry.providerId] : []))];
  if (!providerIds.length) notFound();

  const [{ courses, hasMore }, collaborationData, metrics, identities] = await Promise.all([
    getProviderDashboardCourses(providerIds),
    getProviderCollaborations(actor.userId),
    getProviderMetrics(actor.userId),
    getProviderProfile(providerIds),
  ]);
  return (
    <main id="main-content"
      className="mx-auto min-h-screen min-w-0 w-full max-w-5xl space-y-8 px-4 py-6 md:px-7 md:py-8">
      <header className="flex flex-wrap items-center justify-between gap-4">
        <Link href="/account"
          className="text-sm font-bold text-dena-brand hover:underline">
          بازگشت به حساب من
        </Link>
        <Link href="/provider/courses" className={buttonClassName("secondary")}>
          فهرست همهٔ دوره‌ها
        </Link>
        <Link href="/provider/supervision" className={buttonClassName("secondary")}>
          مدیریت درخواست‌های نظارت دوره
        </Link>
        <Link href="/provider/profile" className={buttonClassName("secondary")}>
          پروفایل ارائه‌دهنده
        </Link>
        <Link href="/provider/learning" className={buttonClassName("secondary")}>
          پیگیری یادگیری
        </Link>
      </header>

      <section aria-label="هویت ارائه‌دهنده" className="flex min-w-0 flex-wrap items-center justify-between gap-4 rounded-xl border border-dena-border bg-white p-5">
        <div><h1 className="break-words text-[22px] font-extrabold text-dena-deep">{identities.map((identity) => identity.name).join("، ")}</h1><p className="mt-1 text-xs text-dena-muted">پنل ارائه‌دهنده · دوره‌ها و وضعیت نظارت</p></div>
        <div className="flex flex-col items-start gap-2">
          {metrics?.approved ? <span className="rounded-md bg-[#fff1e7] px-2.5 py-1 text-xs font-bold text-[#e97925]">دارای همکاری تأییدشده تحت نظارت مؤسسه</span> : <span className="rounded-md bg-amber-50 px-2.5 py-1 text-xs font-bold text-amber-800">همکاری تحت نظارت هنوز تأیید نشده است</span>}
          <Link href="/provider/collaborations" className="rounded-md bg-[#e8f0ff] px-2.5 py-1 text-xs font-bold text-[#3b6eea]">مشاهدهٔ مؤسسه‌های ناظر و وضعیت درخواست‌ها</Link>
        </div>
      </section>

      <section aria-labelledby="provider-overview" className="space-y-4">
        <SectionHeading id="provider-overview" note="آمار کل محدودهٔ فعال ارائه‌دهنده">
          نمای کلی دوره‌ها
        </SectionHeading>
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          {[["کل دوره‌های من",metrics?.courses ?? 0],["دوره‌های منتشرشده",metrics?.published ?? 0],["درخواست‌های در انتظار",metrics?.pending ?? 0],["همکاری‌های تأییدشده",metrics?.approved ?? 0]].map(([label,total]) => <Card key={label} className="space-y-2 p-5"><p className="text-xs text-dena-muted">{label}</p><p className="text-[29px] font-extrabold text-dena-brand">{Number(total).toLocaleString("fa-IR")}</p></Card>)}
        </div>
      </section>

      <section aria-labelledby="provider-supervision" className="space-y-4">
        <SectionHeading id="provider-supervision" note="مجوز همکاری جایگزین تأیید مستقل هر دوره نیست">
          وضعیت همکاری تحت نظارت
        </SectionHeading>
        {collaborationData.collaborations.length ? <ul className="grid gap-3 md:grid-cols-2">
          {collaborationData.collaborations.slice(0, 4).map((collaboration) => <li key={collaboration.id}>
            <Card className="h-full space-y-2">
              <p className="font-extrabold text-dena-deep">{collaboration.instituteName}</p>
              <p className="text-sm text-dena-muted">{collaborationStatusLabels[collaboration.status]}</p>
              <Link href={`/provider/collaborations/${collaboration.id}`} className="inline-flex text-sm font-bold text-dena-brand">پیگیری درخواست</Link>
              {collaboration.status === "approved" && <p className="text-xs leading-6 text-dena-muted">دامنهٔ همکاری فقط با مؤسسهٔ ناظر تأییدشده فعال است.</p>}
            </Card>
          </li>)}
        </ul> : <Card className="space-y-3">
          <p className="font-bold text-dena-deep">هنوز مؤسسهٔ ناظری انتخاب نشده است</p>
          <p className="text-sm leading-7 text-dena-muted">برای فعالیت تحت نظارت، درخواست همکاری برای یک مؤسسهٔ تأییدشده بفرستید.</p>
          <Link href="/provider/collaborations" className={buttonClassName("secondary")}>انتخاب مؤسسهٔ ناظر</Link>
        </Card>}
        {collaborationData.collaborations.length > 4 && <Link href="/provider/collaborations" className="inline-flex text-sm font-bold text-dena-brand hover:underline">مشاهدهٔ همهٔ درخواست‌ها</Link>}
      </section>

      <section aria-labelledby="provider-courses" className="space-y-4">
        <SectionHeading id="provider-courses">
          آخرین دوره‌ها و درخواست‌ها
        </SectionHeading>
        {courses.length === 0 ? (
          <Card className="space-y-4">
            <h2 className="text-lg font-extrabold">دوره‌ای ثبت نشده است</h2>
            <p className="text-sm leading-8 text-dena-muted">
              برای هر دوره باید مؤسسهٔ مسئول جداگانه درخواست نظارت را بررسی کند.
            </p>
            <Link href="/provider/supervision"
              className={buttonClassName("secondary")}>
              ثبت درخواست نظارت دوره
            </Link>
          </Card>
        ) : (
          <ul className="grid gap-4 md:grid-cols-2">
            {courses.map((course) => (
              <li key={course.courseId}
                className="space-y-3 rounded-2xl border border-dena-border bg-white p-6">
                <h2 className="text-lg font-extrabold leading-8">
                  {course.title}
                </h2>
                <p className="text-sm font-semibold text-dena-deep">
                  نظارت: {supervisionLabels[course.supervisionStatus]}
                </p>
                <p className="text-sm text-dena-muted">
                  انتشار: {publicationLabels[course.publicationStatus]}
                </p>
                <p className="text-sm text-dena-muted">
                  ویدئوهای آماده: {course.readyVideos.toLocaleString("fa-IR")}
                </p>
                <p className="text-sm text-dena-muted">
                  ثبت‌نام فعال: {course.activeEnrollmentCount.toLocaleString("fa-IR")}
                </p>
                <p className="text-sm text-dena-muted">
                  سؤال تمرینی: {practiceLabels[course.practiceReviewStatus]}
                </p>
                <div className="rounded-xl bg-dena-bg p-4">
                  <p className="text-sm font-bold">ارزیابی‌های یادگیری</p>
                  <dl className="mt-2 space-y-1 text-sm">
                    {Object.entries(course.learningAssessmentReviews).map(([status, total]) => (
                      <div key={status} className="flex justify-between gap-3">
                        <dt className="text-dena-muted">
                          {assessmentStatusLabels[status as keyof typeof assessmentStatusLabels]}
                        </dt>
                        <dd className="font-bold">{total.toLocaleString("fa-IR")}</dd>
                      </div>
                    ))}
                  </dl>
                </div>
                <Link href={`/provider/courses/${course.courseId}`}
                  className={buttonClassName()}>
                  جزئیات و وضعیت همین دوره
                </Link>
                {course.supervisionStatus === "approved" && (
                  <Link href={`/provider/courses/${course.courseId}/assessments`}
                    className={buttonClassName("secondary")}>
                    مدیریت ارزیابی‌های یادگیری
                  </Link>
                )}
                {course.supervisionStatus === "approved" && (
                  <Link href={`/provider/courses/${course.courseId}/practice`}
                    className={buttonClassName("secondary")}>
                    سؤال تمرینی دوره
                  </Link>
                )}
                {course.supervisionStatus === "approved" &&
                  course.publicationStatus === "draft" && (
                    <Link href={`/provider/courses/${course.courseId}/media`}
                      className={buttonClassName("secondary")}>
                      دریافت و پیگیری ویدئوی آزمایشی
                    </Link>
                  )}
              </li>
            ))}
          </ul>
        )}
        {hasMore && (
          <p className="text-sm text-dena-muted">
            این صفحه حداکثر ۲۰ دورهٔ اخیر را نشان می‌دهد؛
            فهرست درخواست‌های نظارت جداگانه در دسترس است.
          </p>
        )}
      </section>

      <Card>
        <h2 className="text-lg font-extrabold">دامنهٔ این فاز</h2>
        <p className="mt-3 text-sm leading-8 text-dena-muted">
          یک تمرین چهارگزینه‌ایِ اختیاری برای هر دوره اکنون قابل ثبت است؛
          شمار ویدئوهای آماده و وضعیت بررسی سؤال فقط metadata واقعی همان دوره‌اند.
          شمار ثبت‌نام فعال فقط تعداد عضویت‌های فعال دوره است و هیچ هویت یا پروندهٔ
          دانش‌آموزی را نشان نمی‌دهد. درآمد و گزارش نتایج آزمون رسمی به این صفحه متصل
          نیستند؛ آزمون رسمی در محدودهٔ دنا یا مؤسسه مدیریت می‌شود.
          تأیید نقش ارائه‌دهنده به معنی تأیید خودکار نظارت یا انتشار دوره نیست.
        </p>
      </Card>
    </main>
  );
}
