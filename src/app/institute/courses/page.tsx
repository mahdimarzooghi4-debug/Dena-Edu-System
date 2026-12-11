import Link from "next/link";
import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { buttonClassName } from "../../../components/ui/button";
import { Card } from "../../../components/ui/card";
import { VerificationBadge } from "../../../components/ui/verification-badge";
import { SectionHeading } from "../../../components/ui/section-heading";
import { getServerAccessContext } from "../../../server/access/actor";
import { getInstituteDashboardCourses } from "../../../server/institute/dashboard";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  title: "دوره‌های مؤسسه | دنا",
  robots: { index: false, follow: false },
};

const supervisionLabels = {
  requested: "در انتظار تصمیم مؤسسه",
  approved: "نظارت همین دوره تأیید شده",
  revoked: "نظارت رد یا لغو شده",
} as const;
const publicationLabels = {
  draft: "پیش‌نویس", published: "منتشرشده", archived: "بایگانی‌شده",
} as const;
const practiceLabels = {
  not_created: "ثبت نشده",
  pending: "در انتظار بازبینی مستقل",
  approved: "تأییدشده",
  rejected: "ردشده",
} as const;
const assessmentLabels = {
  pending: "در انتظار بررسی",
  approved: "تأییدشده",
  rejected: "ردشده",
} as const;

export default async function InstituteCoursesPage({
  searchParams,
}: { searchParams: Promise<{ cursor?: string | string[]; query?: string | string[]; status?: string | string[] }> }) {
  if (!process.env.DATABASE_URL || !process.env.BETTER_AUTH_SECRET ||
      !process.env.BETTER_AUTH_URL) redirect("/login");
  const actor = await getServerAccessContext();
  if (!actor) redirect("/login");
  const instituteIds = [...new Set(actor.memberships.flatMap((membership) =>
    membership.role === "institute" ? [membership.instituteId] : []))];
  if (!instituteIds.length) notFound();

  const { cursor, query: rawQuery, status: rawStatus } = await searchParams;
  if (Array.isArray(cursor) || Array.isArray(rawQuery) || Array.isArray(rawStatus)) notFound();
  const query = rawQuery?.trim() ?? "";
  if (query.length > 200) notFound();
  const status = rawStatus === "draft" || rawStatus === "published" || rawStatus === "archived"
    ? rawStatus : undefined;
  if (rawStatus && !status) notFound();
  const result = await getInstituteDashboardCourses(actor.userId, instituteIds, cursor, { query, status });
  if (result.invalidCursor) notFound();
  const pageHref = (nextCursor?: string) => {
    const params = new URLSearchParams();
    if (query) params.set("query", query);
    if (status) params.set("status", status);
    if (nextCursor) params.set("cursor", nextCursor);
    return "/institute/courses" + (params.size ? "?" + params.toString() : "");
  };

  return (
    <main id="main-content" dir="rtl" className="min-h-screen bg-[#f8f7fc]">
      <header className="flex min-h-[72px] flex-wrap items-center justify-between gap-4 border-b border-[#e5e1ed] bg-white px-5 py-4 md:px-8">
        <h1 className="text-xl font-extrabold text-dena-deep">دوره‌های تحت نظارت من</h1>
        <Link href="/account" className="rounded-lg border border-dena-border bg-dena-bg px-4 py-2 text-sm font-bold text-dena-brand">حساب من</Link>
      </header>
      <div className="space-y-6 p-5 md:p-8">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <Link href="/institute" className="text-sm font-bold text-dena-brand hover:underline">
          بازگشت به خانهٔ مؤسسه
        </Link>
        <Link href="/institute/providers" className={buttonClassName("secondary")}>
          بررسی درخواست‌های نظارت
        </Link>
      </div>

      <section className="rounded-xl border border-dena-border bg-white px-5 py-5">
        <h2 className="text-lg font-extrabold text-dena-deep">مدیریت دوره‌ها</h2>
        <p className="mt-2 max-w-3xl text-sm leading-8 text-dena-muted">
          دوره‌های تحت نظارت و دوره‌های متعلق به مؤسسه در محدودهٔ فعال شما نمایش داده می‌شوند.
          آمار ارزیابی‌ها از داده‌های همان صفحه محاسبه می‌شود.
        </p>
      </section>

      <form action="/institute/courses" method="get" role="search" aria-label="جست‌وجو و فیلتر دوره‌های مؤسسه"
        className="flex flex-wrap items-end gap-3 rounded-xl border border-dena-border bg-white p-4">
        <div className="min-w-0 basis-full sm:basis-[220px] sm:flex-1">
          <label htmlFor="institute-course-query" className="block text-sm font-bold">جست‌وجو در دوره‌ها</label>
          <input id="institute-course-query" name="query" type="search" maxLength={200} defaultValue={query}
            className="mt-2 min-h-11 w-full rounded-lg border border-dena-border px-3 text-sm" />
        </div>
        <div>
          <label htmlFor="institute-course-status" className="block text-sm font-bold">وضعیت انتشار</label>
          <select id="institute-course-status" name="status" defaultValue={status ?? ""}
            className="mt-2 min-h-11 rounded-lg border border-dena-border bg-white px-3 text-sm">
            <option value="">همه وضعیت‌ها</option>
            <option value="published">منتشرشده</option>
            <option value="draft">پیش‌نویس</option>
            <option value="archived">بایگانی‌شده</option>
          </select>
        </div>
        <button type="submit" className={buttonClassName()}>اعمال فیلتر</button>
        {(query || status) && <Link href="/institute/courses" className={buttonClassName("secondary")}>پاک‌کردن فیلترها</Link>}
        <p className="w-full text-xs leading-6 text-dena-muted">فیلتر روی همه دوره‌های مجاز مؤسسه پیش از صفحه‌بندی اعمال می‌شود.</p>
      </form>

      <section aria-labelledby="institute-course-list" className="space-y-4">
        <SectionHeading id="institute-course-list" note="۲۰ دوره در هر صفحه">
          دوره‌ها و وضعیت‌ها
        </SectionHeading>
        {result.courses.length === 0 ? (
          <Card className="space-y-3">
            <h2 className="font-extrabold">{query || status ? "دوره‌ای با این فیلترها پیدا نشد" : "دوره‌ای برای نمایش نیست"}</h2>
            <p className="text-sm leading-7 text-dena-muted">
              {query || status ? "عبارت جست‌وجو یا وضعیت انتشار را تغییر دهید." : "دوره پس از ثبت درخواست نظارت یا انتقال مالکیت به مؤسسه در این فهرست ظاهر می‌شود."}
            </p>
            <Link href="/institute/providers" className={buttonClassName()}>
              رفتن به صف نظارت
            </Link>
          </Card>
        ) : (
          <ul className="grid gap-4 md:grid-cols-2">
            {result.courses.map((course) => (
              <li key={course.courseId}>
                <Card className="h-full min-w-0 space-y-3 rounded-xl p-5">
                  <h2 className="break-words text-lg font-extrabold leading-8">{course.title}</h2>
                  <div className="flex flex-wrap items-center gap-2 text-sm text-dena-muted">
                    {course.providerName && <>
                      <span>{course.providerName}</span>
                      {course.providerCollaborationApproved && <VerificationBadge kind="provider" />}
                    </>}
                    {course.ownerType === "independent_educator" && course.independentEducatorName && <>
                      <span>{course.independentEducatorName}</span>
                      <VerificationBadge kind="independent-educator" />
                    </>}
                    {course.ownerType === "institute" && <span>مالک دوره: مؤسسه</span>}
                    <span>{course.instituteName}</span>
                    <VerificationBadge kind="institute" />
                  </div>
                  <p className="text-sm font-semibold">
                    نظارت: {supervisionLabels[course.supervisionStatus]}
                  </p>
                  <p className="text-sm text-dena-muted">
                    انتشار: {publicationLabels[course.publicationStatus]}
                  </p>
                  <p className="text-sm text-dena-muted">
                    ویدئوهای آماده: {course.readyVideos.toLocaleString("fa-IR")}
                  </p>
                  <p className="text-sm text-dena-muted">
                    ثبت‌نام فعال: {course.activeEnrollmentCount === null ? "خارج از دامنه دسترسی" : course.activeEnrollmentCount.toLocaleString("fa-IR")}
                  </p>
                  <p className="text-sm text-dena-muted">
                    سؤال تمرینی: {practiceLabels[course.practiceReviewStatus]}
                  </p>
                  <div className="space-y-1 rounded-xl bg-dena-bg p-4 text-sm">
                    <p className="font-bold">ارزیابی‌های یادگیری</p>
                    <dl>
                      {Object.entries(course.learningAssessmentReviews).map(([status, total]) => (
                        <div key={status} className="flex justify-between gap-3">
                          <dt className="text-dena-muted">
                            {assessmentLabels[status as keyof typeof assessmentLabels]}
                          </dt>
                          <dd className="font-bold">{total.toLocaleString("fa-IR")}</dd>
                        </div>
                      ))}
                    </dl>
                  </div>
                  <Link href={`/institute/courses/${course.courseId}`}
                    className={buttonClassName()}>
                    جزئیات همین دوره
                  </Link>
                  {course.supervisionStatus === "requested" && (
                    <Link href="/institute/providers" className={buttonClassName("secondary")}>
                      رفتن به صف تصمیم نظارت
                    </Link>
                  )}
                  {course.supervisionStatus === "approved" && (
                    <Link href={`/institute/students?courseId=${encodeURIComponent(course.courseId)}`} className={buttonClassName("secondary")}>
                      دانش‌آموزان همین دوره
                    </Link>
                  )}
                  {course.supervisionStatus === "approved" && (
                    <Link href={`/institute/sessions?courseId=${encodeURIComponent(course.courseId)}`} className={buttonClassName("secondary")}>
                      محتوای همین دوره
                    </Link>
                  )}
                  {course.supervisionStatus === "approved" && (
                    <Link href={`/institute/courses/${course.courseId}/assessments`}
                      className={buttonClassName("secondary")}>
                      بازبینی ارزیابی‌های یادگیری
                    </Link>
                  )}
                </Card>
              </li>
            ))}
          </ul>
        )}
        <nav className="flex flex-wrap justify-between gap-3" aria-label="صفحه‌بندی دوره‌ها">
          {cursor && (
            <Link href={pageHref()} className={buttonClassName("secondary")}>
              صفحهٔ نخست
            </Link>
          )}
          {result.nextCursor && (
            <Link href={pageHref(result.nextCursor)}
              className={buttonClassName("secondary")}>
              دوره‌های بعدی
            </Link>
          )}
        </nav>
      </section>
      </div>
    </main>
  );
}
