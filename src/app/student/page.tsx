import Link from "next/link";
import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { Card } from "../../components/ui/card";
import { buttonClassName } from "../../components/ui/button";
import { StudentShell } from "../../components/student/student-shell";
import { getServerAccessContext } from "../../server/access/actor";
import { getStudentProgressOverview } from "../../server/student/progress-overview";
import { nextStudentCourseAction } from "../../server/student/next-action";
import { getStudentExamCatalog } from "../../server/assessments/exam-management";
import { getStudentProfile } from "../../server/student/profile";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  title: "خانه دانش‌آموز | دنا",
  robots: { index: false, follow: false },
};

function progressPercent(marked: number, ready: number) {
  return ready > 0 ? Math.min(100, Math.round((marked / ready) * 100)) : 0;
}

function displayExamDate(value: Date) {
  return new Intl.DateTimeFormat("fa-IR", {
    dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Tehran",
  }).format(value);
}

function examHref(exam: {
  id: string; attemptId: string | null; latestAttemptId: string | null;
}) {
  const attemptId = exam.attemptId ?? exam.latestAttemptId;
  return attemptId
    ? "/student/exams/" + encodeURIComponent(exam.id) + "/attempt/" + encodeURIComponent(attemptId)
    : "/student/exams/" + encodeURIComponent(exam.id);
}

function examStatusLabel(exam: {
  attemptStatus: "in_progress" | "submitted" | "expired" | null;
  canStart: boolean;
}) {
  if (exam.attemptStatus === "in_progress") return "در حال انجام";
  if (exam.attemptStatus === "submitted") return "نتیجه ثبت‌شده";
  if (exam.attemptStatus === "expired") return "زمان تلاش پایان یافت";
  return exam.canStart ? "آماده انجام" : "برنامه‌ریزی‌شده";
}

function examActionLabel(exam: {
  attemptId: string | null; latestAttemptId: string | null; canStart: boolean;
}) {
  if (exam.attemptId) return "ادامه آزمون";
  if (exam.latestAttemptId) return "مشاهده نتیجه";
  return exam.canStart ? "شروع آزمون" : "مشاهده جزئیات";
}

export default async function StudentHomePage() {
  if (!process.env.DATABASE_URL || !process.env.BETTER_AUTH_SECRET ||
      !process.env.BETTER_AUTH_URL) redirect("/login");

  const actor = await getServerAccessContext();
  if (!actor) redirect("/login");
  if (!actor.memberships.some((entry) => entry.role === "student")) notFound();

  const [progressOverview, examCatalog, profile] = await Promise.all([
    getStudentProgressOverview(actor.userId),
    getStudentExamCatalog(actor.userId),
    getStudentProfile(actor.userId),
  ]);
  const courses = progressOverview.courses;
  const exams = examCatalog?.exams ?? [];
  const featuredCourse = courses[0];
  const featuredAction = featuredCourse
    ? nextStudentCourseAction(
      featuredCourse.courseId,
      featuredCourse.readyVideos,
      featuredCourse.markedVideos,
      featuredCourse.practice.state,
    )
    : null;
  const now = new Date();
  const nextExam =
    exams.find((exam) => exam.eligible && exam.attemptStatus === "in_progress") ??
    exams.find((exam) => exam.eligible && exam.canStart) ??
    exams.find((exam) => exam.eligible && exam.status === "published" &&
      exam.endsAt >= now && !exam.latestAttemptId && exam.attemptStatus === null);
  const homeExams = exams.filter((exam) => exam.eligible || exam.latestAttemptId).slice(0, 3);
  const displayedProgress = progressPercent(
    progressOverview.displayedMarkedVideos,
    progressOverview.displayedReadyVideos,
  );

  return (
    <StudentShell active="home" title="خانه من">
      <div className="space-y-4 md:space-y-8">
        <section aria-labelledby="student-home-greeting" className="space-y-2 text-right">
          <h2 id="student-home-greeting" className="break-words text-[28px] font-extrabold leading-relaxed text-dena-ink md:text-[32px]">
            سلام، {profile?.name || "به دنا خوش آمدی"} 👋
          </h2>
          <p className="text-base leading-7 text-dena-muted">
            آماده‌ای مسیر امروزت رو ادامه بدی؟
          </p>
        </section>

        <section aria-labelledby="student-ai-tutor" className="space-y-3 rounded-[20px] border border-dena-border bg-white p-6 md:space-y-4">
          <div dir="ltr" className="flex flex-wrap items-center justify-between gap-2 md:items-start md:gap-5">
            <span dir="rtl" className="shrink-0 rounded-full bg-dena-bg px-3 py-2 text-[13px] font-bold text-dena-brand">
              در حال آماده‌سازی
            </span>
            <div dir="rtl" className="min-w-0 flex-1 text-right">
              <h2 id="student-ai-tutor" className="text-[22px] font-extrabold leading-8 text-dena-ink md:text-2xl">
                معلم هوشمند
              </h2>
              <p className="mt-1 text-sm leading-[22px] text-dena-muted md:leading-7">
                با داده‌های آموزشی دنا آغاز می‌شود و بعد با ویدئوهای مجاز دوره‌های تو، برای مسیر خودت رشد می‌کند.
              </p>
            </div>
          </div>
          <div className="flex flex-col items-start gap-2 text-right">
            <p className="text-xs leading-5 text-dena-muted md:leading-6">
              گفت‌وگو پس از آماده‌سازی و ارزیابی سرویس فعال می‌شود.
            </p>
            <Link href="/student/ai-tutor" className={buttonClassName("primary", "min-w-[192px] max-w-full")}>
              آشنایی با معلم هوشمند
            </Link>
          </div>
        </section>

        {featuredCourse && featuredAction ? (
          <section aria-labelledby="student-continue-course" className="rounded-[16px] border border-dena-border bg-white p-5 md:rounded-[20px] md:p-6 shadow-[0_8px_12px_rgba(91,76,226,0.08)]">
            <div className="space-y-4">
              <div className="space-y-2 text-right">
                <h2 id="student-continue-course" className="break-words text-[22px] font-extrabold md:text-2xl text-dena-ink">
                  {featuredCourse.title}
                </h2>
                <p className="text-sm text-dena-muted">دوره‌ای که در حال حاضر به آن دسترسی داری</p>
                <span className="inline-flex rounded-full bg-dena-lavender px-3 py-2 text-xs font-bold text-dena-brand">
                  {featuredCourse.practice.state === "answered"
                    ? "تمرین پاسخ داده شده"
                    : featuredCourse.practice.state === "not_attempted"
                      ? "تمرین آماده انجام"
                      : "در حال یادگیری"}
                </span>
              </div>
              <div className="space-y-2">
                <div dir="ltr" className="flex flex-wrap items-center justify-between gap-2 text-xs font-semibold text-dena-muted">
                  <span dir="rtl">{progressPercent(featuredCourse.markedVideos, featuredCourse.readyVideos).toLocaleString("fa-IR")}٪ علامت تکمیل</span>
                  <span dir="rtl">
                    {featuredCourse.markedVideos.toLocaleString("fa-IR")} از {featuredCourse.readyVideos.toLocaleString("fa-IR")} ویدئوی آماده
                  </span>
                </div>
                <div
                  role="progressbar"
                  aria-label={"نسبت ویدئوهای علامت‌خورده در دوره " + featuredCourse.title}
                  aria-valuemin={0}
                  aria-valuemax={100}
                  aria-valuenow={progressPercent(featuredCourse.markedVideos, featuredCourse.readyVideos)}
                  className="h-[10px] overflow-hidden rounded-full bg-dena-lavender"
                >
                  <div
                    className="h-full rounded-full bg-dena-mint"
                    style={{ width: String(progressPercent(featuredCourse.markedVideos, featuredCourse.readyVideos)) + "%" }}
                  />
                </div>
                <p className="text-xs leading-6 text-dena-muted">
                  ویدئوهای علامت‌خورده به انتخاب خودت صرفاً نشانگر انتخابی تو هستند و اثبات تماشا یا یادگیری نیستند.
                </p>
                {featuredCourse.practice.state === "answered" && (
                  <p className="text-xs leading-6 text-dena-muted">
                    پاسخ تمرین کوتاه تو ثبت شده است.
                  </p>
                )}
              </div>
              <div className="flex justify-start">
                <Link href={featuredAction.href} className={buttonClassName("primary", "w-full md:w-auto md:min-w-[220px]")}>
                  {featuredAction.label}
                </Link>
              </div>
            </div>
          </section>
        ) : (
          <Card className="space-y-3 rounded-[20px] p-6">
            <h2 className="text-xl font-extrabold text-dena-ink">فعلاً دورهٔ قابل ادامه‌ای نداری</h2>
            <p className="text-sm leading-7 text-dena-muted">
              دوره‌های دارای ثبت‌نام فعال و دسترسی فعلی، پس از آماده‌شدن محتوا در این بخش نمایش داده می‌شوند.
            </p>
            <Link href="/student/courses" className={buttonClassName("secondary")}>
              مشاهده دوره‌ها
            </Link>
          </Card>
        )}

        <section aria-labelledby="student-next-step">
          <Card dir="rtl" className="space-y-4 rounded-[16px] p-5 md:rounded-[20px] md:p-6">
            <div dir="ltr" className="flex flex-wrap items-center justify-between gap-4">
              <div dir="rtl" className="order-2 min-w-0 flex-1 break-words text-right md:order-1 md:text-left">
                <p className="text-xs font-semibold text-dena-muted">دوره مرتبط</p>
                <p className="mt-1 text-sm font-bold text-dena-ink">
                  {nextExam?.courseTitle ?? "بدون دوره مرتبط"}
                </p>
              </div>
              <span dir="rtl" className="order-1 shrink-0 rounded-full bg-dena-lavender px-3 py-2 text-xs font-bold text-dena-brand md:order-2">
                {nextExam ? examStatusLabel(nextExam) : "نیازمند برنامه‌ریزی"}
              </span>
            </div>
            <div className="space-y-2 text-right">
              <p className="text-xs font-semibold text-dena-muted">گام بعدی</p>
              <h2 id="student-next-step" className="text-xl font-extrabold text-dena-ink">
                {nextExam?.title ?? "آزمون و ارزیابی بعدی"}
              </h2>
              {nextExam ? (
                <p className="text-sm text-dena-muted">
                  زمان شروع برنامه‌ریزی‌شده: {displayExamDate(nextExam.startsAt)}
                </p>
              ) : (
                <p className="text-sm leading-7 text-dena-muted">
                  در حال حاضر آزمون منتشرشده و قابل دسترسی برای شروع در این بخش وجود ندارد.
                </p>
              )}
            </div>
            <div className="flex justify-start">
              {nextExam ? (
                <Link href={examHref(nextExam)} className={buttonClassName("primary", "w-full md:w-auto md:min-w-[180px]")}>
                  {examActionLabel(nextExam)}
                </Link>
              ) : (
                <Link href="/student/assessments" className={buttonClassName("secondary", "w-full md:w-auto")}>
                  مشاهده تمرین‌ها و آزمون‌ها
                </Link>
              )}
            </div>
          </Card>
        </section>

        <section aria-labelledby="student-courses" className="space-y-4">
          <div dir="ltr" className="flex flex-wrap items-center justify-between gap-3">
            <Link dir="rtl" href="/student/courses" className="text-sm font-semibold text-dena-brand hover:underline">
              مشاهده همه دوره‌ها
            </Link>
            <h2 dir="rtl" id="student-courses" className="text-2xl font-extrabold text-dena-ink">
              دوره‌های من
            </h2>
          </div>
          {courses.length === 0 ? (
            <Card className="rounded-[20px] p-5">
              <p className="text-sm leading-7 text-dena-muted">
                هنوز دوره‌ای با ثبت‌نام فعال و دسترسی فعلی برای نمایش وجود ندارد.
              </p>
            </Card>
          ) : (
            <ul dir="ltr" className="grid gap-3 md:grid-cols-2 md:gap-4 xl:grid-cols-3">
              {courses.slice(0, 3).map((course) => {
                const action = nextStudentCourseAction(
                  course.courseId, course.readyVideos, course.markedVideos, course.practice.state,
                );
                return (
                  <li dir="rtl" key={course.courseId} className="flex min-w-0 items-center gap-3 rounded-[16px] border border-dena-border bg-white px-4 py-3 md:flex-col md:items-stretch md:p-5 md:shadow-[0_8px_12px_rgba(91,76,226,0.08)]">
                    <div className="min-w-0 flex-1 space-y-1 text-right md:flex-none">
                      <h3 className="break-words text-base font-extrabold text-dena-ink">{course.title}</h3>
                      <p className="text-xs text-dena-muted">
                        {course.markedVideos.toLocaleString("fa-IR")} از {course.readyVideos.toLocaleString("fa-IR")} ویدئوی آماده علامت‌خورده
                      </p>
                      <div aria-hidden="true" className="h-1 overflow-hidden rounded-full bg-dena-lavender md:hidden">
                        <div className="h-full rounded-full bg-dena-mint" style={{ width: String(progressPercent(course.markedVideos, course.readyVideos)) + "%" }} />
                      </div>
                    </div>
                    <div dir="ltr" className="flex shrink-0 flex-col items-end gap-2 md:mt-auto md:flex-row md:flex-wrap md:items-center md:justify-between md:gap-3">
                      <span dir="rtl" className="max-w-[108px] rounded-full bg-dena-lavender px-2 py-1 text-center text-[11px] font-bold text-dena-brand md:max-w-none md:px-3 md:py-2 md:text-xs">
                        {course.practice.state === "answered"
                          ? "تمرین ثبت‌شده"
                          : course.practice.state === "not_attempted"
                            ? "تمرین آماده"
                            : "بدون تمرین تأییدشده"}
                      </span>
                      <Link dir="rtl" href={action.href} className="inline-flex min-h-11 items-center rounded-full bg-dena-lavender px-3 text-sm font-bold text-dena-brand hover:underline md:min-h-0 md:bg-transparent md:px-0">
                        ادامه
                      </Link>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
          {courses.length > 3 && (
            <p className="text-xs leading-6 text-dena-muted">
              سه دوره از فهرست اخیر نمایش داده شده‌اند. برای مشاهده فهرست کامل به بخش دوره‌ها برو.
            </p>
          )}
          {progressOverview.hasMore && (
            <p className="text-xs leading-6 text-dena-muted">
              داده این نما حداکثر ۲۰ دوره دارای دسترسی فعلی را در بر می‌گیرد.
            </p>
          )}
        </section>

        <section dir="ltr" aria-label="تمرین‌ها و مسیر رشد" className="grid gap-4 md:gap-6 lg:grid-cols-2">
          <Card dir="rtl" className="min-w-0 space-y-4 rounded-[20px] p-5 md:p-6">
            <div dir="ltr" className="flex flex-wrap items-center justify-between gap-3">
              <Link dir="rtl" href="/student/assessments" className="text-sm font-semibold text-dena-brand hover:underline">
                مشاهده همه
              </Link>
              <h2 dir="rtl" className="text-xl font-extrabold text-dena-ink">تمرین‌ها و آزمون‌ها</h2>
            </div>
            {homeExams.length > 0 ? (
              <ul className="space-y-3">
                {homeExams.map((exam) => (
                  <li key={exam.id} className="flex min-w-0 flex-wrap items-center justify-between gap-3 border-b border-dena-border pb-3 last:border-0 last:pb-0">
                    <div className="min-w-0 flex-1 text-right">
                      <h3 className="break-words text-sm font-bold text-dena-ink">{exam.title}</h3>
                      <p className="mt-1 text-xs text-dena-muted">{examStatusLabel(exam)}</p>
                    </div>
                    <Link href={examHref(exam)} className="shrink-0 text-xs font-bold text-dena-brand hover:underline">
                      {examActionLabel(exam)}
                    </Link>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-sm leading-7 text-dena-muted">
                هنوز آزمون منتشرشده یا تلاش ثبت‌شده‌ای برای نمایش وجود ندارد.
              </p>
            )}
          </Card>

          <Card dir="rtl" className="min-w-0 space-y-4 rounded-[20px] p-5 md:p-6">
            <div dir="ltr" className="flex flex-col-reverse items-end gap-3 md:flex-row md:flex-wrap md:items-center md:justify-between">
              <div dir="rtl" className="flex flex-wrap gap-4">
                <Link href="/student/progress" className="text-sm font-semibold text-dena-brand hover:underline">
                  پیگیری یادگیری
                </Link>
                <Link href="/student/growth" className="text-sm font-semibold text-dena-brand hover:underline">
                  مشاهده مسیر رشد
                </Link>
              </div>
              <h2 dir="rtl" className="text-xl font-extrabold text-dena-ink">مسیر رشد من</h2>
            </div>
            <h3 className="text-sm font-bold text-dena-muted">نمای کلی یادگیری</h3>
            <p className="text-xs font-semibold text-dena-muted">این هفته (از شنبه به وقت تهران)</p>
            <p className="text-sm font-bold leading-7 text-dena-ink">
              این هفته: {progressOverview.weeklyMarkedVideos.toLocaleString("fa-IR")} ویدئو را خودت تکمیل‌شده علامت زدی / {progressOverview.weeklyAnsweredPractices.toLocaleString("fa-IR")} تمرین پاسخ دادی.
            </p>
            <div className="space-y-2">
              <div
                role="progressbar"
                aria-label="نسبت ویدئوهای علامت‌خورده در فهرست دوره‌های دارای دسترسی"
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={displayedProgress}
                className="h-[10px] overflow-hidden rounded-full bg-dena-lavender"
              >
                <div className="h-full rounded-full bg-dena-mint" style={{ width: String(displayedProgress) + "%" }} />
              </div>
              <p className="text-xs font-semibold text-dena-muted">
                {displayedProgress.toLocaleString("fa-IR")}٪ از ویدئوهای آماده در فهرست فعلی با انتخاب خودت علامت تکمیل خورده‌اند.
              </p>
            </div>
            <p className="text-xs leading-6 text-dena-muted">
              این شاخص خوداظهاری است و اثبات تماشا، یادگیری یا نمره رسمی نیست.
            </p>
          </Card>
        </section>

        <section aria-labelledby="student-elite-club">
          <Card className="space-y-4 rounded-[20px] p-5 md:p-6">
            <div dir="ltr" className="flex flex-wrap items-center justify-between gap-3">
              <Link dir="rtl" href="/student/elite-club" className="text-sm font-semibold text-dena-brand hover:underline">
                مشاهده باشگاه
              </Link>
              <h2 dir="rtl" id="student-elite-club" className="text-2xl font-extrabold text-dena-ink">
                باشگاه نخبگان
              </h2>
            </div>
            <p className="text-sm leading-7 text-dena-muted">
              با ادامه مسیر یادگیری، وضعیت و فرصت‌های در دسترس خودت را در باشگاه نخبگان دنبال کن.
            </p>
          </Card>
        </section>

        <p className="text-xs leading-6 text-dena-muted">
          <Link href="/student/privacy" className="font-semibold text-dena-brand hover:underline">
            مدیریت یادداشت‌های شخصی و حریم خصوصی
          </Link>
          {" "}· یادداشت‌های خصوصی فقط برای خودت قابل مشاهده‌اند.
        </p>
      </div>
    </StudentShell>
  );
}
