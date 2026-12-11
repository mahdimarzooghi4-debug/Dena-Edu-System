import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { Card } from "@/components/ui/card";
import { StudentShell } from "@/components/student/student-shell";
import { LearningAssessmentCard } from "@/components/student/learning-assessment-card";
import { getServerAccessContext } from "@/server/access/actor";
import { getStudentProgressOverview } from "@/server/student/progress-overview";
import { getStudentDashboardCourses } from "@/server/student/dashboard";
import { getStudentLearningAssessments } from "@/server/assessments/learning-assessment";
import { getStudentExamCatalog } from "@/server/assessments/exam-management";
import { StudentExamCard } from "@/components/student/student-exam-card";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  title: "تمرین‌ها و آزمون‌ها | دنا",
  robots: { index: false, follow: false },
};

export default async function StudentAssessmentsPage({
  searchParams,
}: { searchParams: Promise<{ courseId?: string | string[]; status?: string | string[] }> }) {
  if (!process.env.DATABASE_URL || !process.env.BETTER_AUTH_SECRET ||
      !process.env.BETTER_AUTH_URL) redirect("/login");
  const actor = await getServerAccessContext();
  if (!actor) redirect("/login");
  if (!actor.memberships.some((entry) => entry.role === "student")) notFound();

  const query = await searchParams;
  const [overview, courseResult, examResult] = await Promise.all([
    getStudentProgressOverview(actor.userId),
    getStudentDashboardCourses(actor.userId),
    getStudentExamCatalog(actor.userId),
  ]);
  const learning = await Promise.all(courseResult.courses.map(async (course) => ({
    course,
    data: await getStudentLearningAssessments(actor.userId, course.courseId),
  })));
  const assessmentGroups = learning.flatMap(({ course, data }) =>
    (data?.assessments ?? []).map((assessment) => ({ course, assessment: {
      ...assessment,
      attempts: assessment.attempts.map((attempt) => ({
        ...attempt,
        submittedAt: attempt.submittedAt?.toISOString() ?? null,
      })),
    } })),
  );
  const practices = overview.courses.filter((course) => course.practice.state !== "not_available");
  const allowedStatuses = ["all", "done", "pending", "ready"] as const;
  const status = allowedStatuses.includes(query.status as typeof allowedStatuses[number])
    ? query.status as typeof allowedStatuses[number] : "all";
  const courseId = typeof query.courseId === "string" ? query.courseId : "";
  if (Array.isArray(query.courseId) || (courseId && !courseResult.courses.some((course) => course.courseId === courseId))) notFound();
  const assessmentState = (assessment: (typeof assessmentGroups)[number]["assessment"]) => {
    const latest = assessment.attempts.at(-1);
    if (latest?.outcome === "completed") return "done";
    if (latest?.status === "in_progress" || latest?.outcome === "needs_review") return "pending";
    return "ready";
  };
  const examState = (exam: NonNullable<typeof examResult>["exams"][number]) =>
    exam.attemptStatus === "in_progress" ? "pending" :
      exam.attemptStatus === "submitted" || exam.attemptStatus === "expired" ? "done" :
        exam.canStart ? "ready" : "pending";
  const visibleAssessments = assessmentGroups.filter(({ course, assessment }) =>
    (!courseId || course.courseId === courseId) &&
    (status === "all" || assessmentState(assessment) === status));
  const visiblePractices = practices.filter((course) =>
    (!courseId || course.courseId === courseId) &&
    (status === "all" ||
      (status === "done" && course.practice.state === "answered") ||
      (status === "ready" && course.practice.state === "not_attempted")));
  const visibleExams = (examResult?.exams ?? []).filter((exam) =>
    (!courseId || exam.courseId === courseId) &&
    (status === "all" || examState(exam) === status));
  const priorityAssessment = visibleAssessments.find(({ assessment }) =>
    assessmentState(assessment) === "ready" || assessmentState(assessment) === "pending");
  const priorityExam = visibleExams.find((exam) =>
    examState(exam) === "ready" || examState(exam) === "pending");
  const priorityPractice = visiblePractices.find((course) =>
    course.practice.state === "not_attempted");
  const statusHref = (nextStatus: typeof allowedStatuses[number]) => {
    const params = new URLSearchParams();
    if (courseId) params.set("courseId", courseId);
    if (nextStatus !== "all") params.set("status", nextStatus);
    const queryString = params.toString();
    return `/student/assessments${queryString ? `?${queryString}` : ""}`;
  };

  return (
    <StudentShell active="assessments" title="تمرین‌ها و آزمون‌ها">
      <div className="space-y-6">
        <section className="hidden rounded-[22px] bg-dena-lavender px-6 py-7 md:block md:px-8">
          <p className="text-sm font-bold text-dena-brand">تمرین‌ها و آزمون‌ها</p>
          <h2 className="mt-2 text-2xl font-extrabold text-dena-deep md:text-3xl">
            فعالیت‌های آموزشی دوره‌هایت را اینجا دنبال کن.
          </h2>
          <p className="mt-2 max-w-3xl text-sm leading-8 text-dena-muted">
            ارزیابی‌های تأییدشدهٔ هر دوره و تمرین‌های فعال همین‌جا نمایش داده می‌شوند.
            آزمون سراسری یک فرایند جداگانه است و در این بخش شبیه‌سازی نمی‌شود.
          </p>
        </section>

        <form action="/student/assessments" method="get" className="hidden rounded-[22px] border border-dena-border bg-white p-4 md:block md:p-5">
          <input type="hidden" name="status" value={status} />
          <div className="flex flex-wrap items-end gap-4">
            <div className="min-w-0 basis-full text-sm font-bold text-dena-deep sm:basis-56 sm:flex-1">
              <label htmlFor="assessment-course-filter">دوره</label>
              <select id="assessment-course-filter" name="courseId" defaultValue={courseId}
                className="mt-2 min-h-11 w-full rounded-xl border border-dena-border bg-white px-3 text-sm font-normal">
                <option value="">همه دوره‌ها</option>
                {courseResult.courses.map((course) => <option key={course.courseId} value={course.courseId}>{course.title}</option>)}
              </select>
            </div>
            <button type="submit" className="min-h-11 rounded-xl bg-dena-brand px-5 text-sm font-bold text-white">اعمال فیلتر</button>
          </div>
          <nav className="mt-4 flex flex-wrap gap-1 rounded-xl bg-dena-bg p-1.5" aria-label="فیلتر وضعیت فعالیت">
            {([
              ["all", "همه"],
              ["ready", "آماده انجام"],
              ["pending", "در انتظار"],
              ["done", "نتیجه ثبت‌شده"],
            ] as const).map(([value, label]) => <Link key={value} href={statusHref(value)}
              aria-current={status === value ? "page" : undefined}
              className={`rounded-lg px-3 py-2 text-sm font-bold ${status === value ? "bg-dena-lavender text-dena-brand" : "bg-white text-dena-muted hover:bg-dena-lavender"}`}>
              {label}
            </Link>)}
          </nav>
        </form>

        <section className="space-y-3 md:hidden" aria-label="فیلتر فعالیت‌ها">
          <div className="space-y-1 text-right">
            <h2 className="text-xl font-extrabold text-dena-ink">تمرین‌ها و آزمون‌ها</h2>
            <p className="text-xs leading-5 text-dena-muted">فعالیت‌های آموزشی دوره‌هایت را اینجا دنبال کن.</p>
          </div>
          <nav className="flex gap-2 overflow-x-auto pb-1" aria-label="فیلتر وضعیت فعالیت">
            {([
              ["all", "همه"],
              ["ready", "آماده انجام"],
              ["pending", "در انتظار"],
              ["done", "انجام‌شده"],
            ] as const).map(([value, label]) => <Link key={value} href={statusHref(value)}
              aria-current={status === value ? "page" : undefined}
              className={`shrink-0 rounded-xl border px-3 py-2 text-xs font-bold ${status === value
                ? "border-transparent bg-dena-lavender text-dena-brand"
                : "border-dena-border bg-white text-dena-muted"}`}>
              {label}
            </Link>)}
          </nav>
          <details className="rounded-xl border border-dena-border bg-white px-3 py-2">
            <summary className="cursor-pointer text-xs font-bold text-dena-deep">
              {courseId ? "تغییر فیلتر دوره" : "فیلتر بر اساس دوره"}
            </summary>
            <form action="/student/assessments" method="get" className="mt-3 flex gap-2">
              <input type="hidden" name="status" value={status} />
              <label className="sr-only" htmlFor="assessment-course-filter-mobile">دوره</label>
              <select id="assessment-course-filter-mobile" name="courseId" defaultValue={courseId}
                className="min-h-10 min-w-0 flex-1 rounded-xl border border-dena-border bg-white px-3 text-xs">
                <option value="">همه دوره‌ها</option>
                {courseResult.courses.map((course) => <option key={course.courseId} value={course.courseId}>{course.title}</option>)}
              </select>
              <button type="submit" className="min-h-10 rounded-xl bg-dena-brand px-3 text-xs font-bold text-white">اعمال</button>
            </form>
          </details>
        </section>

        {(priorityAssessment || priorityExam || priorityPractice) && (
          <Card className="space-y-3 rounded-[16px] border-[1.5px] border-dena-brand p-4 shadow-sm md:hidden">
            <div className="flex items-center justify-between gap-2">
              <span className="rounded-full bg-dena-lavender px-2.5 py-1 text-[10px] font-bold text-dena-brand">
                آماده انجام
              </span>
              <span className="min-w-0 truncate text-xs text-dena-muted">
                {priorityAssessment?.course.title ?? priorityExam?.courseTitle ?? priorityPractice?.title ?? "فعالیت آموزشی"}
              </span>
            </div>
            <div>
              <h3 className="text-base font-extrabold text-dena-ink">
                {priorityAssessment?.assessment.title ?? priorityExam?.title ?? "تمرین دوره"}
              </h3>
              <p className="mt-1 text-xs leading-5 text-dena-muted">
                {priorityAssessment
                  ? "ارزیابی یادگیری تأییدشدهٔ این دوره"
                  : priorityExam
                    ? priorityExam.examType === "dena_coordinated" ? "آزمون هماهنگ دنا" : "آزمون مؤسسه"
                    : "تمرین تأییدشدهٔ دوره"}
              </p>
            </div>
            <Link href={priorityAssessment
              ? `#learning-assessment-${priorityAssessment.assessment.id}`
              : priorityExam
                ? `#student-exam-${priorityExam.id}`
                : `#course-practice-${priorityPractice!.courseId}`}
              className="inline-flex min-h-11 w-full items-center justify-center rounded-xl bg-dena-brand px-4 text-sm font-bold text-white">
              مشاهده فعالیت
            </Link>
          </Card>
        )}

        {visibleExams.length > 0 && (
          <section className="space-y-4" aria-labelledby="scheduled-exams-title">
            <div>
              <p className="text-sm font-bold text-dena-brand">دو مدل آزمون مستقل از ارزیابی یادگیری</p>
              <h2 id="scheduled-exams-title" className="mt-1 text-xl font-extrabold text-dena-deep">
                آزمون‌های برنامه‌ریزی‌شده و هماهنگ دنا
              </h2>
            </div>
            <div className="grid gap-4 md:grid-cols-2">
              {visibleExams.map((exam) => <div key={exam.id} id={`student-exam-${exam.id}`}><StudentExamCard exam={exam} /></div>)}
            </div>
          </section>
        )}


        {visibleAssessments.length > 0 && (
          <section className="space-y-4" aria-labelledby="learning-assessments-title">
            <h2 id="learning-assessments-title" className="text-xl font-extrabold text-dena-deep">ارزیابی یادگیری دوره</h2>
            <div className="grid gap-4 md:grid-cols-2">
              {visibleAssessments.map(({ course, assessment }) => (
                <div key={assessment.id} id={`learning-assessment-${assessment.id}`} className="space-y-2">
                  <p className="px-1 text-xs font-bold text-dena-muted">دوره: {course.title}</p>
                  <LearningAssessmentCard courseId={course.courseId} assessment={assessment} />
                </div>
              ))}
            </div>
          </section>
        )}

        {visiblePractices.length > 0 && (
          <section className="space-y-4" aria-labelledby="course-practices-title">
            <h2 id="course-practices-title" className="text-xl font-extrabold text-dena-deep">تمرین‌های دوره</h2>
            <ul className="grid gap-4 md:grid-cols-2">
              {visiblePractices.map((course) => (
                <li key={course.courseId} id={`course-practice-${course.courseId}`}>
                  <Card className="h-full min-w-0 break-words rounded-[20px] p-5">
                    <p className="text-xs font-bold text-dena-brand">تمرین دوره</p>
                    <h3 className="mt-2 text-lg font-extrabold">{course.title}</h3>
                    <p className="mt-3 text-sm leading-7 text-dena-muted">
                      {course.practice.state === "not_attempted"
                        ? "تمرین تأییدشده در انتظار پاسخ شماست."
                        : course.practice.correct
                          ? "پاسخ ثبت‌شدهٔ شما در این تمرین درست بوده است."
                          : "پاسخ شما ثبت شده است."}
                    </p>
                    <a href={`/student/courses/${course.courseId}/watch`} className="mt-5 inline-flex rounded-xl border border-dena-line px-4 py-2 text-sm font-bold text-dena-deep hover:bg-dena-bg">
                      {course.practice.state === "not_attempted" ? "رفتن به تمرین" : "مشاهده دوره"}
                    </a>
                  </Card>
                </li>
              ))}
            </ul>
          </section>
        )}

        {visibleAssessments.length === 0 && visiblePractices.length === 0 && visibleExams.length === 0 && (
          <Card className="rounded-[22px] p-6">
            <h2 className="text-lg font-extrabold">فعلاً ارزیابی قابل دسترسی ندارید</h2>
            <p className="mt-2 text-sm leading-7 text-dena-muted">
              فعالیتی با فیلتر فعلی پیدا نشد؛ برای دیدن سایر فعالیت‌های مجاز، فیلتر را تغییر دهید.
            </p>
          </Card>
        )}

        <Card className="rounded-[22px] border-dashed p-5">
          <p className="text-xs leading-7 text-dena-muted">
            کلید پاسخ و درستی هر سؤال نمایش داده نمی‌شود. در ارزیابی یادگیری، نتیجهٔ «نیاز به مرور»
            شما را به درس‌های مرتبط هدایت می‌کند؛ ثبت بازبینی به‌صورت خوداظهاری است.
          </p>
        </Card>
      </div>
    </StudentShell>
  );
}
