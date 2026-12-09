import Link from "next/link";
import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { ExamCreationForm } from "../../../../components/assessments/exam-creation-form";
import { getServerAccessContext } from "../../../../server/access/actor";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "ساخت آزمون | پنل مؤسسه", robots: { index: false, follow: false } };

export default async function NewInstituteExamPage() {
  if (!process.env.DATABASE_URL || !process.env.BETTER_AUTH_SECRET || !process.env.BETTER_AUTH_URL) redirect("/login");
  const actor = await getServerAccessContext();
  if (!actor) redirect("/login");
  if (!actor.memberships.some((membership) => membership.role === "institute")) notFound();
  return <main id="main-content" dir="rtl" className="min-h-screen bg-[#f8f7fc]">
    <header className="flex min-h-[72px] flex-wrap items-center justify-between gap-3 border-b border-dena-border bg-white px-5 py-4 md:px-8">
      <h1 className="min-w-0 break-words text-xl font-extrabold text-dena-deep">ساخت آزمون</h1>
      <Link href="/institute/exams" className="text-sm font-bold text-dena-brand hover:underline">بازگشت به آزمون‌ها</Link>
    </header>
    <div className="space-y-6 p-5 md:p-8">
    <p className="text-sm font-bold text-dena-brand">آزمون برنامه‌ریزی‌شدهٔ مؤسسه</p>
    <ExamCreationForm kind="institute" />
  </div>
  </main>;
}
