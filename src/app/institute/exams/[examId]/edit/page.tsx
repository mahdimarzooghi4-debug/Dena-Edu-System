import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { z } from "zod";
import { InstituteExamEditForm } from "@/components/assessments/institute-exam-edit-form";
import { getServerAccessContext } from "@/server/access/actor";
import { getInstituteExamEdit } from "@/server/assessments/exam-management";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "ویرایش آزمون | دنا", robots: { index: false, follow: false } };

export default async function InstituteExamEditPage({ params }: { params: Promise<{ examId: string }> }) {
  if (!process.env.DATABASE_URL || !process.env.BETTER_AUTH_SECRET || !process.env.BETTER_AUTH_URL) redirect("/login");
  const actor = await getServerAccessContext();
  if (!actor) redirect("/login");
  if (!actor.memberships.some((membership) => membership.role === "institute")) notFound();
  const { examId } = await params;
  if (!z.uuid().safeParse(examId).success) notFound();
  const data = await getInstituteExamEdit(actor.userId, examId);
  if (!data) notFound();
  return <main id="main-content" dir="rtl" className="mx-auto min-h-screen max-w-5xl space-y-6 p-5 md:p-8">
    <h1 className="text-2xl font-extrabold">ویرایش آزمون</h1>
    <p className="text-sm leading-7 text-dena-muted">آزمون دارای تلاش ثبت‌شده، شروع‌شده یا لغوشده قابل ویرایش نیست.</p>
    <InstituteExamEditForm {...data} />
  </main>;
}
