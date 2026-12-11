import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { Card } from "../../../components/ui/card";
import { buttonClassName } from "../../../components/ui/button";
import { FreeCourses } from "../../../components/student/free-courses";
import { StudentShell } from "../../../components/student/student-shell";
import { getServerAccessContext } from "../../../server/access/actor";
import { getStudentProgressOverview } from "../../../server/student/progress-overview";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "دوره‌های من | دنا", robots: { index: false, follow: false } };

const filters = [
  { value: "all", label: "همه" },
  { value: "learning", label: "در حال یادگیری" },
  { value: "complete", label: "تکمیل‌شده" },
] as const;

export default async function StudentCoursesPage({
  searchParams,
}: { searchParams: Promise<{ status?: string }> }) {
  if (!process.env.DATABASE_URL || !process.env.BETTER_AUTH_SECRET || !process.env.BETTER_AUTH_URL) redirect("/login");
  const actor = await getServerAccessContext();
  if (!actor) redirect("/login");
  if (!actor.memberships.some((member) => member.role === "student")) notFound();

  const [{ status: queryStatus }, progress] = await Promise.all([
    searchParams,
    getStudentProgressOverview(actor.userId),
  ]);
  const status = filters.some((filter) => filter.value === queryStatus) ? queryStatus! : "all";
  const visibleCourses = progress.courses.filter((course) => {
    const complete = course.readyVideos > 0 && course.markedVideos >= course.readyVideos;
    if (status === "complete") return complete;
    if (status === "learning") return !complete;
    return true;
  });

  return (
    <StudentShell active="courses" title="دوره‌های من">
      <div className="space-y-4 md:space-y-7">
        <section className="space-y-1 text-right">
          <h2 id="student-my-courses" className="text-[22px] font-extrabold text-dena-deep md:text-3xl">دوره‌های من</h2>
          <p className="text-[13px] leading-6 text-dena-muted">دوره‌هایی که در آن‌ها ثبت‌نام کرده‌ای</p>
        </section>

        <section className="space-y-4" aria-labelledby="student-my-courses">
          <nav aria-label="فیلتر دوره‌ها" className="flex flex-wrap justify-end gap-2">
            {filters.map((filter) => <Link key={filter.value}
              href={filter.value === "all" ? "/student/courses" : `/student/courses?status=${filter.value}`}
              aria-current={status === filter.value ? "page" : undefined}
              className={`rounded-full border px-4 py-2.5 text-sm font-bold transition-colors ${status === filter.value ? "border-dena-brand bg-dena-brand text-white" : "border-dena-border bg-white text-dena-muted hover:bg-dena-bg"}`}>
              {filter.label}
            </Link>)}
          </nav>
          <p className="text-[11px] leading-5 text-dena-muted">نشانگرها بر پایهٔ علامت‌گذاری شخصی هستند و زمان تماشا را اثبات نمی‌کنند.</p>

          {visibleCourses.length === 0 ? (
            <Card className="rounded-[22px] p-6">
              <h3 className="font-extrabold text-dena-deep">{progress.courses.length === 0 ? "هنوز در دوره‌ای ثبت‌نام نکرده‌ای" : "دوره‌ای با این وضعیت پیدا نشد"}</h3>
              <p className="mt-2 text-sm leading-7 text-dena-muted">از فهرست دوره‌های قابل ثبت‌نام، دوره‌ای را برای شروع انتخاب کن.</p>
              <Link href="#available-courses" className={buttonClassName("secondary", "mt-4")}>دیدن دوره‌های قابل ثبت‌نام</Link>
            </Card>
          ) : (
            <ul className="grid gap-3 md:grid-cols-2 md:gap-4">
              {visibleCourses.map((course) => {
                const percent = course.readyVideos > 0 ? Math.min(100, Math.round(course.markedVideos / course.readyVideos * 100)) : 0;
                const complete = course.readyVideos > 0 && course.markedVideos >= course.readyVideos;
                return <li key={course.courseId}>
                  <Card dir="ltr" className="grid grid-cols-[48px_minmax(0,1fr)] items-start gap-3 rounded-[16px] p-3 shadow-[0_8px_12px_rgba(91,76,226,0.08)] md:flex md:h-full md:flex-col md:gap-4 md:rounded-[20px] md:p-5">
                    <div aria-hidden="true" className="grid size-12 place-items-center rounded-[12px] bg-dena-lavender text-dena-brand md:hidden">
                      <svg className="size-6" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                        <path d="M12 7v14" /><path d="M3 5.5C3 4.7 3.7 4 4.5 4H12v17H5a2 2 0 0 1-2-2z" /><path d="M21 5.5c0-.8-.7-1.5-1.5-1.5H12v17h7a2 2 0 0 0 2-2z" />
                      </svg>
                    </div>
                    <div dir="rtl" className="col-start-2 row-start-1 flex min-w-0 flex-col items-end gap-2 md:w-full">
                      <div className="flex w-full min-w-0 items-start justify-between gap-2">
                        <div className="min-w-0 break-words text-right">
                          <h3 className="text-[15px] font-extrabold text-dena-deep md:text-lg">{course.title}</h3>
                          <p className="mt-1 text-xs font-bold text-dena-deep">{complete ? "تکمیل‌شده" : "در حال یادگیری"}</p>
                        </div>
                        <span className="shrink-0 rounded-full bg-dena-lavender px-2.5 py-1 text-[11px] font-bold text-dena-brand md:text-xs">{percent.toLocaleString("fa-IR")}٪</span>
                      </div>
                      <div className="w-full space-y-1">
                        <div dir="ltr" className="flex items-center justify-between gap-2 text-[10px] text-dena-muted md:text-xs">
                          <span>{percent.toLocaleString("fa-IR")}٪ پیشرفت</span>
                          <span dir="rtl">{course.markedVideos.toLocaleString("fa-IR")} از {course.readyVideos.toLocaleString("fa-IR")} ویدئوی آماده</span>
                        </div>
                        <div className="h-1.5 overflow-hidden rounded-full bg-dena-lavender" role="progressbar" aria-label={`علامت‌های تکمیل شخصی برای ${course.title}`} aria-valuemin={0} aria-valuemax={100} aria-valuenow={percent}>
                          <div className="h-full rounded-full bg-dena-mint" style={{ width: `${percent}%` }} />
                        </div>
                      </div>
                      <Link href={`/student/courses/${course.courseId}`} className="inline-flex min-h-8 items-center justify-center rounded-full bg-dena-brand px-3 text-xs font-bold text-white transition-colors hover:bg-dena-deep focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-dena-brand md:mt-auto md:self-end">
                        {complete ? "مشاهده دوره" : "ادامه یادگیری"}
                      </Link>
                    </div>
                  </Card>
                </li>;
              })}
            </ul>
          )}
          {progress.hasMore && <p className="text-xs leading-6 text-dena-muted">برای حفظ سرعت صفحه، این نما حداکثر ۲۰ دوره را نمایش می‌دهد.</p>}
        </section>

        <section id="available-courses" className="space-y-4 border-t border-dena-border pt-6" aria-labelledby="available-courses-title">
          <div><p className="text-sm font-bold text-dena-brand">شروع یادگیری تازه</p><h2 id="available-courses-title" className="mt-1 text-xl font-extrabold text-dena-deep">دوره‌های رایگان قابل ثبت‌نام</h2><p className="mt-1 text-sm leading-7 text-dena-muted">فقط دوره‌های منتشرشده با نظارت تأییدشده و محتوای آماده برای ثبت‌نام نشان داده می‌شوند.</p></div>
          <Card className="rounded-[22px] p-5 md:p-7"><FreeCourses /></Card>
        </section>
      </div>
    </StudentShell>
  );
}
