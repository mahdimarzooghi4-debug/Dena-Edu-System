import Link from "next/link";
import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { z } from "zod";
import { StudentExamStartAction } from "@/components/student/student-exam-start-action";
import { StudentShell } from "@/components/student/student-shell";
import { getServerAccessContext } from "@/server/access/actor";
import { getStudentExamCatalog } from "@/server/assessments/exam-management";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "جزئیات آزمون | دنا", robots: { index: false, follow: false } };

export default async function StudentExamDetailsPage({
  params,
}: { params: Promise<{ examId: string }> }) {
  if (!process.env.DATABASE_URL || !process.env.BETTER_AUTH_SECRET || !process.env.BETTER_AUTH_URL) redirect("/login");
  const actor = await getServerAccessContext();
  if (!actor) redirect("/login");
  if (!actor.memberships.some((item) => item.role === "student")) notFound();
  const { examId } = await params;
  if (!z.uuid().safeParse(examId).success) notFound();
  const catalog = await getStudentExamCatalog(actor.userId);
  const exam = catalog?.exams.find((item) => item.id === examId);
  if (!exam || !exam.eligible) notFound();

  const now = new Date();
  const canStart = exam.canStart;
  const backHref = "/student/assessments";

  return <StudentShell active="assessments" title="جزئیات آزمون">
    <div className="mx-auto max-w-4xl space-y-6">
      <Link href={backHref} className="hidden text-sm font-bold text-dena-brand hover:underline md:inline">بازگشت به تمرین‌ها و آزمون‌ها</Link>
      <section className="min-w-0 space-y-5 break-words rounded-[22px] border border-dena-border bg-white p-4 md:p-8">
        <header className="space-y-3">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0 text-right">
              <p className="text-xs font-bold text-dena-brand">
                {exam.examType === "dena_coordinated" ? "آزمون هماهنگ دنا" : "آزمون برنامه‌ریزی‌شده"}
              </p>
              <h2 className="mt-2 break-words text-xl font-extrabold leading-8 text-dena-deep md:text-3xl">{exam.title}</h2>
            </div>
            <span className="shrink-0 rounded-full bg-dena-lavender px-3 py-1.5 text-xs font-bold text-dena-brand">
              {exam.attemptStatus === "in_progress" ? "در حال انجام" :
                exam.status === "published" && canStart ? "آماده انجام" :
                  exam.status !== "published" ? "در انتظار انتشار" :
                    now < exam.startsAt ? "هنوز شروع نشده" :
                      now >= exam.endsAt ? "مهلت آزمون پایان یافته" : "آماده‌سازی"}
            </span>
          </div>
          <p className="text-sm text-dena-muted">دوره مرتبط: {exam.courseId && exam.courseTitle
            ? <Link href={"/student/courses/" + encodeURIComponent(exam.courseId)} className="font-bold text-dena-brand hover:underline">{exam.courseTitle}</Link>
            : "آزمون هماهنگ دنا"}</p>
        </header>
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="flex items-start justify-between gap-3 border-b border-dena-border pb-2 sm:block sm:rounded-2xl sm:border-0 sm:bg-dena-bg sm:p-4"><p className="text-sm text-dena-muted sm:text-xs">وضعیت</p>
            <p className="mt-1 font-bold text-dena-deep">{exam.attemptStatus === "in_progress" ? "در حال انجام" : exam.status === "published" && canStart ? "آماده انجام" : exam.status !== "published" ? "در انتظار انتشار" : now < exam.startsAt ? "هنوز شروع نشده" : now >= exam.endsAt ? "مهلت آزمون پایان یافته" : "آماده‌سازی"}</p></div>
          <div className="flex items-start justify-between gap-3 border-b border-dena-border pb-2 sm:block sm:rounded-2xl sm:border-0 sm:bg-dena-bg sm:p-4"><p className="text-sm text-dena-muted sm:text-xs">تعداد پرسش</p>
            <p className="mt-1 font-bold text-dena-deep">{exam.questionCount.toLocaleString("fa-IR")} سؤال</p></div>
          <div className="flex items-start justify-between gap-3 border-b border-dena-border pb-2 sm:block sm:rounded-2xl sm:border-0 sm:bg-dena-bg sm:p-4"><p className="text-sm text-dena-muted sm:text-xs">مدت آزمون</p>
            <p className="mt-1 font-bold text-dena-deep">{exam.durationMinutes.toLocaleString("fa-IR")} دقیقه</p></div>
          <div className="flex items-start justify-between gap-3 border-b border-dena-border pb-2 sm:block sm:rounded-2xl sm:border-0 sm:bg-dena-bg sm:p-4"><p className="text-sm text-dena-muted sm:text-xs">بازه شرکت</p>
            <p className="mt-1 min-w-0 flex-1 break-words text-left text-xs font-bold leading-5 text-dena-deep sm:mt-1 sm:flex-none sm:text-sm sm:leading-7">
              {new Intl.DateTimeFormat("fa-IR", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Tehran" }).format(exam.startsAt)}
              <span className="block sm:inline"> تا {new Intl.DateTimeFormat("fa-IR", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Tehran" }).format(exam.endsAt)}</span>
            </p></div>
          <div className="flex items-start justify-between gap-3 border-b border-dena-border pb-2 sm:block sm:rounded-2xl sm:border-0 sm:bg-dena-bg sm:p-4">
            <p className="text-sm text-dena-muted sm:text-xs">دفعات مجاز</p>
            <p className="mt-1 font-bold text-dena-deep">{exam.attemptLimit.toLocaleString("fa-IR")} بار</p>
          </div>
        </div>
        <div className="space-y-2">
          <h2 className="font-bold text-dena-deep">راهنمای آزمون</h2>
          <p className="whitespace-pre-wrap break-words text-sm leading-8 text-dena-muted">{exam.instructions}</p>
        </div>
        <p className="text-xs leading-6 text-dena-muted">
          {exam.passingCorrectCount !== null && <>حدنصاب: {exam.passingCorrectCount.toLocaleString("fa-IR")} پاسخ درست.{" "}</>}
          پاسخ‌ها پس از تأیید ذخیره از سرور ثبت می‌شوند. با پایان زمان، پاسخ‌های ذخیره‌شده مبنای نتیجه هستند.
          {exam.attemptNumber !== null && <> تلاش {exam.attemptNumber.toLocaleString("fa-IR")} از {exam.attemptLimit.toLocaleString("fa-IR")}.</>}
        </p>
        {exam.attemptStatus && exam.attemptStatus !== "in_progress" && exam.latestAttemptId && (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-dena-lavender p-4">
            <p className="text-sm font-bold text-dena-deep">
              {exam.attemptStatus === "expired" ? "زمان تلاش قبلی پایان یافت" : "نتیجهٔ آخرین تلاش"}:
              {" "}{exam.earnedPoints !== null && exam.totalPoints !== null
                ? `${exam.earnedPoints} از ${exam.totalPoints} امتیاز` : "امتیاز ثبت نشده است"}
            </p>
            <Link href={"/student/exams/" + encodeURIComponent(exam.id) + "/attempt/" + encodeURIComponent(exam.latestAttemptId)}
              className="text-sm font-bold text-dena-brand hover:underline">دیدن نتیجه</Link>
          </div>
        )}
        {exam.attemptId ? <Link href={"/student/exams/" + encodeURIComponent(exam.id) + "/attempt/" + encodeURIComponent(exam.attemptId)}
          className="inline-flex min-h-11 w-full items-center justify-center rounded-xl bg-dena-brand px-5 text-sm font-bold text-white hover:bg-dena-deep sm:w-auto">ادامه آزمون</Link>
          : canStart ? <StudentExamStartAction examId={exam.id}
            label={exam.attemptNumber ? "شروع تلاش بعدی" : "شروع آزمون"}
            className="w-full justify-center rounded-xl sm:w-auto" />
          : <p className="rounded-xl bg-dena-lavender p-4 text-sm font-bold leading-7 text-dena-deep">
            {exam.status !== "published" ? "این آزمون هنوز منتشر نشده است." :
              (exam.attemptNumber ?? 0) >= exam.attemptLimit ? "دفعات مجاز شرکت در آزمون به پایان رسیده است." :
                now < exam.startsAt ? "آزمون در زمان شروع اعلام‌شده در دسترس خواهد بود." : "مهلت شرکت در این آزمون پایان یافته است."}
          </p>}
      </section>
    </div>
  </StudentShell>;
}
