import Link from "next/link";
import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { buttonClassName } from "../../../components/ui/button";
import { Card } from "../../../components/ui/card";
import { SectionHeading } from "../../../components/ui/section-heading";
import { getServerAccessContext } from "../../../server/access/actor";
import { getInstituteAssessmentQueue } from "../../../server/institute/assessment-queue";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  title: "تمرین‌ها و آزمون‌ها | دنا",
  robots: { index: false, follow: false },
};

export default async function InstituteAssessmentsPage({
  searchParams,
}: { searchParams: Promise<{ practiceCursor?: string; learningCursor?: string }> }) {
  if (!process.env.DATABASE_URL || !process.env.BETTER_AUTH_SECRET ||
      !process.env.BETTER_AUTH_URL) redirect("/login");
  const actor = await getServerAccessContext();
  if (!actor) redirect("/login");
  const instituteIds = [...new Set(actor.memberships.flatMap((membership) =>
    membership.role === "institute" ? [membership.instituteId] : []))];
  if (!instituteIds.length) notFound();

  const cursors = await searchParams;
  const result = await getInstituteAssessmentQueue(instituteIds, {
    practice: cursors.practiceCursor,
    learning: cursors.learningCursor,
  });
  if (result.invalidCursor) notFound();

  return (
    <main id="main-content" dir="rtl" className="min-h-screen bg-[#f8f7fc]">
      <header className="flex min-h-[72px] flex-wrap items-center justify-between gap-4 border-b border-dena-border bg-white px-5 py-4 md:px-8">
        <h1 className="min-w-0 break-words text-xl font-extrabold text-dena-deep">تمرین‌ها و آزمون‌ها</h1>
        <Link href="/institute" className="text-sm font-bold text-dena-brand hover:underline">داشبورد مؤسسه</Link>
      </header>
      <div className="min-w-0 space-y-6 p-5 md:p-8">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <Link href="/institute" className="text-sm font-bold text-dena-brand hover:underline">
          بازگشت به خانهٔ مؤسسه
        </Link>
        <Link href="/institute/courses" className={buttonClassName("secondary")}>
          دوره‌های مؤسسه
        </Link>
      </div>
      <section className="rounded-xl border border-dena-border bg-white p-5 md:p-6">
        <p className="text-sm font-bold text-dena-brand">صف بازبینی مستقل</p>
        
        <p className="mt-2 max-w-3xl text-sm leading-8 text-dena-muted">
          فقط موارد در انتظار بررسیِ دوره‌های پیش‌نویس با نظارت تأییدشده در دامنهٔ شما.
          تصمیم نهایی در صفحهٔ همان دوره ثبت می‌شود.
        </p>
      </section>

      <section aria-labelledby="practice-review-queue" className="space-y-4">
        <SectionHeading id="practice-review-queue"
          note={`${result.practicePendingCount.toLocaleString("fa-IR")} مورد در صف`}>
          سؤال‌های تمرینی
        </SectionHeading>
        {result.practice.length === 0 ? (
          <Card><p className="text-sm text-dena-muted">سؤال تمرینی در انتظار بررسی نیست.</p></Card>
        ) : (
          <ul className="grid gap-4 md:grid-cols-2">
            {result.practice.map((item) => (
              <li key={item.id}>
                <Card className="space-y-3 p-5">
                  <h2 className="font-extrabold">{item.courseTitle}</h2>
                  <p className="text-sm text-dena-muted">
                    ثبت: {new Intl.DateTimeFormat("fa-IR", {
                      dateStyle: "medium", timeZone: "Asia/Tehran",
                    }).format(item.createdAt)}
                  </p>
                  <Link href={`/institute/courses/${item.courseId}/practice`}
                    className={buttonClassName("secondary")}>
                    بازبینی سؤال این دوره
                  </Link>
                </Card>
              </li>
            ))}
          </ul>
        )}
        <nav className="flex flex-wrap justify-between gap-3" aria-label="صفحه‌بندی تمرین‌ها">
          {cursors.practiceCursor && (
            <Link href="/institute/assessments" className={buttonClassName("secondary")}>
              صفحهٔ نخست تمرین‌ها
            </Link>
          )}
          {result.nextPracticeCursor && (
            <Link href={`/institute/assessments?practiceCursor=${encodeURIComponent(result.nextPracticeCursor)}${cursors.learningCursor ? `&learningCursor=${encodeURIComponent(cursors.learningCursor)}` : ""}`}
              className={buttonClassName("secondary")}>
              تمرین‌های بعدی
            </Link>
          )}
        </nav>
      </section>

      <section aria-labelledby="learning-review-queue" className="space-y-4">
        <SectionHeading id="learning-review-queue"
          note={`${result.learningPendingCount.toLocaleString("fa-IR")} مورد در صف`}>
          ارزیابی‌های یادگیری
        </SectionHeading>
        {result.learning.length === 0 ? (
          <Card><p className="text-sm text-dena-muted">ارزیابی یادگیری در انتظار بررسی نیست.</p></Card>
        ) : (
          <ul className="grid gap-4 md:grid-cols-2">
            {result.learning.map((item) => (
              <li key={item.id}>
                <Card className="space-y-3 p-5">
                  <p className="text-sm text-dena-muted">{item.courseTitle}</p>
                  <h2 className="font-extrabold">{item.title}</h2>
                  <p className="text-sm text-dena-muted">
                    {item.questionCount.toLocaleString("fa-IR")} سؤال · ثبت: {new Intl.DateTimeFormat("fa-IR", {
                      dateStyle: "medium", timeZone: "Asia/Tehran",
                    }).format(item.createdAt)}
                  </p>
                  <Link href={`/institute/courses/${item.courseId}/assessments#assessment-${item.id}`}
                    className={buttonClassName("secondary")}>
                    بازبینی ارزیابی
                  </Link>
                </Card>
              </li>
            ))}
          </ul>
        )}
        <nav className="flex flex-wrap justify-between gap-3" aria-label="صفحه‌بندی ارزیابی‌ها">
          {cursors.learningCursor && (
            <Link href="/institute/assessments" className={buttonClassName("secondary")}>
              صفحهٔ نخست ارزیابی‌ها
            </Link>
          )}
          {result.nextLearningCursor && (
            <Link href={`/institute/assessments?learningCursor=${encodeURIComponent(result.nextLearningCursor)}${cursors.practiceCursor ? `&practiceCursor=${encodeURIComponent(cursors.practiceCursor)}` : ""}`}
              className={buttonClassName("secondary")}>
              ارزیابی‌های بعدی
            </Link>
          )}
        </nav>
      </section>
    </div>
    </main>
  );
}
