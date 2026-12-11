import Link from "next/link";
import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { z } from "zod";
import { Card } from "@/components/ui/card";
import { getServerAccessContext } from "@/server/access/actor";
import { getInstituteExams } from "@/server/assessments/exam-management";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "آزمون هماهنگ دنا | پنل مؤسسه", robots: { index: false, follow: false } };
const date = (value: Date) => new Intl.DateTimeFormat("fa-IR", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Tehran" }).format(value);

export default async function InstituteNationalExamPage({ params }: { params: Promise<{ examId: string }> }) {
  if (!process.env.DATABASE_URL || !process.env.BETTER_AUTH_SECRET || !process.env.BETTER_AUTH_URL) redirect("/login");
  const actor = await getServerAccessContext();
  if (!actor) redirect("/login");
  if (!actor.memberships.some((membership) => membership.role === "institute")) notFound();
  const { examId } = await params;
  if (!z.uuid().safeParse(examId).success) notFound();
  const { denaExams } = await getInstituteExams(actor.userId, { nationalId: examId });
  const exam = denaExams[0];
  if (!exam) notFound();
  const now = new Date();
  return <main id="main-content" dir="rtl" className="min-h-screen bg-[#f8f7fc]">
    <header className="flex min-h-[72px] flex-wrap items-center justify-between gap-3 border-b border-dena-border bg-white px-5 py-4 md:px-8">
      <h1 className="min-w-0 break-words text-xl font-extrabold text-dena-deep">آزمون هماهنگ دنا — فقط مشاهده</h1>
      <Link href="/institute/exams" className="text-sm font-bold text-dena-brand hover:underline">بازگشت به آزمون‌ها</Link>
    </header>
    <div className="space-y-6 p-5 md:p-8">
    <Card className="space-y-4">
      <h2 className="text-xl font-extrabold">{exam.title}</h2>
      <dl className="grid gap-4 rounded-xl bg-dena-bg p-4 text-sm sm:grid-cols-2">
        <div><dt className="text-dena-muted">شروع</dt><dd>{date(exam.startsAt)}</dd></div>
        <div><dt className="text-dena-muted">پایان</dt><dd>{date(exam.endsAt)}</dd></div>
        <div><dt className="text-dena-muted">مدت پاسخ‌گویی</dt><dd>{exam.durationMinutes.toLocaleString("fa-IR")} دقیقه</dd></div>
        <div><dt className="text-dena-muted">تعداد سؤال</dt><dd>{exam.questionCount.toLocaleString("fa-IR") + " سؤال"}</dd></div>
        <div><dt className="text-dena-muted">وضعیت</dt><dd>{exam.endsAt <= now ? "پایان‌یافته" : exam.startsAt > now ? "هنوز آغاز نشده" : "در بازه برگزاری"}</dd></div>
      </dl>
      <p className="text-sm leading-7 text-dena-muted">فقط اطلاعات آزمون منتشرشده نمایش داده می‌شود. ایجاد، ویرایش، پاسخ‌های صحیح و نمرات فردی این آزمون در اختیار مؤسسه نیست.</p>
    </Card>
  </div>
  </main>;
}
