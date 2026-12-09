import Link from "next/link";
import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { z } from "zod";
import { Card } from "@/components/ui/card";
import { StudentShell } from "@/components/student/student-shell";
import { getServerAccessContext } from "@/server/access/actor";
import { getStudentProblemSolvingSession } from "@/server/student/problem-solving";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "جزئیات جلسه رفع اشکال | دنا", robots: { index: false, follow: false } };
const labels = { scheduled: "برنامه‌ریزی‌شده", held: "برگزارش‌شده", cancelled: "لغوشده" } as const;

export default async function ProblemSolvingSessionDetailsPage({ params }: {
  params: Promise<{ courseId: string; teamMemberId: string; sessionId: string }>;
}) {
  if (!process.env.DATABASE_URL || !process.env.BETTER_AUTH_SECRET || !process.env.BETTER_AUTH_URL) redirect("/login");
  const actor = await getServerAccessContext();
  if (!actor) redirect("/login");
  if (!actor.memberships.some((item) => item.role === "student")) notFound();
  const { courseId, teamMemberId, sessionId } = await params;
  if (![courseId, teamMemberId, sessionId].every((id) => z.uuid().safeParse(id).success)) notFound();
  const session = await getStudentProblemSolvingSession(actor.userId, courseId, teamMemberId, sessionId);
  if (!session) notFound();
  const back = "/student/courses/" + courseId + "/team/" + teamMemberId;
  return <StudentShell active="courses" title="جزئیات جلسه رفع اشکال">
    <div className="mx-auto max-w-2xl space-y-5">
      <Link href={back} className="text-sm font-bold text-dena-brand hover:underline">بازگشت به جلسات رفع اشکال</Link>
      <Card className="min-w-0 space-y-4 break-words rounded-[22px] p-4 md:p-6">
        <p className="text-sm font-bold text-dena-brand">جزئیات جلسه رفع اشکال</p>
        <h2 className="text-xl font-extrabold">{session.subject}</h2>
        <dl className="space-y-3 rounded-xl bg-dena-bg p-4 text-sm">
          <div className="flex flex-wrap justify-between gap-3"><dt>پشتیبان</dt><dd className="font-bold">{session.supporterName}</dd></div>
          <div className="flex flex-wrap justify-between gap-3"><dt>دوره</dt><dd className="font-bold">{session.courseTitle}</dd></div>
          <div className="flex flex-wrap justify-between gap-3"><dt>وضعیت</dt><dd className="rounded-md bg-white px-2 py-1 font-bold">{labels[session.status]}</dd></div>
          <div className="flex flex-wrap justify-between gap-3"><dt>زمان جلسه (تهران)</dt><dd><time dateTime={session.scheduledAt.toISOString()}>{session.scheduledAt.toLocaleString("fa-IR", { timeZone: "Asia/Tehran", dateStyle: "medium", timeStyle: "short" })}</time></dd></div>
        </dl>
        <p className="text-xs leading-7 text-dena-muted">این صفحه فقط اطلاعات ثبت‌شده جلسه را نمایش می‌دهد؛ مسیر تماس یا حضور آنلاین از این اطلاعات استنتاج نمی‌شود.</p>
      </Card>
    </div>
  </StudentShell>;
}
