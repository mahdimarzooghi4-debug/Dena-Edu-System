import Link from "next/link";
import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { InstituteQuestionForm } from "../../../../components/institute/question-form";
import { getServerAccessContext } from "../../../../server/access/actor";
import { getInstituteQuestionBank } from "../../../../server/institute/question-bank";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "افزودن سؤال | دنا", robots: { index: false, follow: false } };

export default async function NewInstituteQuestionPage() {
  if (!process.env.DATABASE_URL || !process.env.BETTER_AUTH_SECRET ||
      !process.env.BETTER_AUTH_URL) redirect("/login");
  const actor = await getServerAccessContext();
  if (!actor) redirect("/login");
  if (!actor.memberships.some((member) => member.role === "institute")) notFound();
  const result = await getInstituteQuestionBank(actor.userId);
  return (
    <main id="main-content" dir="rtl" className="min-h-screen bg-[#f8f7fc]">
      <header className="flex min-h-[72px] flex-wrap items-center justify-between gap-3 border-b border-dena-border bg-white px-5 py-4 md:px-8">
      <h1 className="min-w-0 break-words text-xl font-extrabold text-dena-deep">افزودن سؤال جدید</h1>
      <Link href="/institute/question-bank" className="text-sm font-bold text-dena-brand hover:underline">بازگشت به بانک سؤال</Link>
    </header>
    <div className="space-y-6 p-5 md:p-8">
      <p className="text-sm font-bold text-dena-brand">بانک سؤال همین مؤسسه</p>
      <InstituteQuestionForm courses={result.courses} />
    </div>
  </main>
  );
}
