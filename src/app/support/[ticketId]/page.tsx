import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { z } from "zod";
import { StudentShell } from "../../../components/student/student-shell";
import { AdminShell } from "@/components/admin/admin-shell";
import { canonicalSupportOrigin, type AdminSupportOriginParams } from "@/server/support/inbox-navigation";
import { InstituteShell } from "../../../components/institute/institute-shell";
import { Card } from "../../../components/ui/card";
import { SupportThreadHistoryLinks } from "@/components/support/thread-history-links";
import { TicketReplyForm } from "../../../components/support/ticket-reply-form";
import { TicketOperationsForm } from "../../../components/support/ticket-operations-form";
import { TicketAttachments } from "../../../components/support/ticket-attachments";
import { getServerAccessContext } from "../../../server/access/actor";
import { readTechnicalSupportTicket } from "../../../server/support/tickets";
import { listSupportTicketAttachments, supportAttachmentUploadAvailable } from "../../../server/support/attachments";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "درخواست پشتیبانی | دنا", robots: { index: false, follow: false } };
type Props = { params: Promise<{ ticketId: string }>; searchParams: Promise<{ before?: string | string[] } & AdminSupportOriginParams> };
const statusLabels: Record<string, string> = {
  new: "جدید",
  in_progress: "در حال رسیدگی",
  waiting_requester: "منتظر پاسخ شما",
  resolved: "حل‌شده",
  closed: "بسته",
};
const priorityLabels: Record<string, string> = {
  low: "پایین", normal: "عادی", high: "بالا", urgent: "فوری",
};

export default async function SupportTicketPage({ params, searchParams }: Props) {
  if (!process.env.DATABASE_URL || !process.env.BETTER_AUTH_SECRET ||
      !process.env.BETTER_AUTH_URL) redirect("/login");
  const actor = await getServerAccessContext();
  if (!actor) redirect("/login");
  const { ticketId } = await params;
  if (!z.uuid().safeParse(ticketId).success) notFound();
  const { before, ...originParams } = await searchParams;
  if (Array.isArray(before)) notFound();
  const ticket = await readTechnicalSupportTicket(actor.userId, ticketId, false, before);
  if (!ticket) notFound();
  const attachments = await listSupportTicketAttachments(actor.userId, ticketId);
  if (!attachments) notFound();
  const canReply = actor.memberships.some((membership) =>
    membership.role === "admin" && membership.canHandleTechnicalSupport,
  );

  const inboxOrigin = canonicalSupportOrigin(canReply ? originParams : {});
  const studentView = !canReply && actor.memberships.some((membership) => membership.role === "student");
  const instituteView = !canReply && !studentView && actor.memberships.some((membership) => membership.role === "institute");
  const content = (
      <div className="mx-auto max-w-4xl space-y-6">
        <Link href={canReply ? inboxOrigin.inboxHref : instituteView ? "/institute/support" : "/support"}
          className="text-sm font-semibold text-dena-brand underline-offset-4 hover:underline">
          {canReply ? "بازگشت به صندوق ادمین" : "بازگشت به پشتیبانی"}
        </Link>
        <header>
          {studentView ? <h2 className="mt-4 break-words text-2xl font-extrabold text-dena-deep">{ticket.subject}</h2> : <h1 className="mt-4 break-words text-2xl font-extrabold text-dena-deep">{ticket.subject}</h1>}
          <p className="mt-2 text-xs text-dena-muted">ثبت‌شده در {ticket.createdAt.toLocaleString("fa-IR", { timeZone: "Asia/Tehran" })}</p>
          <p className="mt-2 text-sm text-dena-muted">
            وضعیت: {statusLabels[ticket.status] ?? "نامشخص"}
            {canReply && <> · اولویت: {priorityLabels[ticket.priority] ?? "نامشخص"}</>}
          </p>
        </header>
        {canReply && before === undefined && (
          <Card>
            <h2 className="mb-4 text-lg font-bold">رسیدگی به تیکت</h2>
            <TicketOperationsForm ticketId={ticket.id}
              initialStatus={ticket.status as "new" | "in_progress" | "waiting_requester" | "resolved" | "closed"}
              initialPriority={ticket.priority as "low" | "normal" | "high" | "urgent"} />
          </Card>
        )}
        <SupportThreadHistoryLinks href={"/support/" + ticket.id + inboxOrigin.ticketSuffix} olderCursor={ticket.olderMessageCursor} viewingOlder={before !== undefined} />
        <section aria-label="گفت‌وگوی تیکت" className="space-y-3">
          {ticket.messages.map((message) => (
            <Card key={message.id} className={message.fromSupport ? "border-dena-brand/30" : ""}>
              <p className="mb-2 text-xs font-bold text-dena-muted">
                {message.fromSupport ? "پشتیبانی دنا" : "شما"} · {message.createdAt.toLocaleString("fa-IR", { timeZone: "Asia/Tehran" })}
              </p>
              <p className="whitespace-pre-wrap break-words text-sm leading-7">{message.body}</p>
            </Card>
          ))}
        </section>
        {before === undefined && <>
        <Card>
          <TicketAttachments ticketId={ticket.id} attachments={attachments}
            uploadAvailable={supportAttachmentUploadAvailable()}
            remainingSlots={Math.max(0, 3 - attachments.filter((item) => item.status !== "failed").length)} />
        </Card>
        <Card>
          <h2 className="mb-4 text-lg font-bold">افزودن پیام</h2>
          <TicketReplyForm ticketId={ticket.id} />
        </Card>
        </>}
        {canReply && <p className="text-xs text-dena-muted">این حساب مجوز اپراتوری پشتیبانی دارد.</p>}
      </div>
  );
  if (studentView) return <StudentShell active="support" title="درخواست پشتیبانی">{content}</StudentShell>;
  const mainContent = <main id="main-content" className="min-h-screen bg-dena-bg px-5 py-8 md:px-8">{content}</main>;
  if (canReply) return <AdminShell active="support" canHandleSupport>{mainContent}</AdminShell>;
  return instituteView ? <InstituteShell>{mainContent}</InstituteShell> : mainContent;
}
