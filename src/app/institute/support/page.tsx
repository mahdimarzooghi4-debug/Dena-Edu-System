import Link from "next/link";
import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { buttonClassName } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { TicketCreateForm } from "@/components/support/ticket-create-form";
import { getServerAccessContext } from "@/server/access/actor";
import { listRequesterTechnicalSupportTickets, supportStatuses, type SupportStatus } from "@/server/support/tickets";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "پشتیبانی مؤسسه | دنا", robots: { index: false, follow: false } };
const labels: Record<SupportStatus, string> = {
  new: "جدید", in_progress: "در حال رسیدگی", waiting_requester: "منتظر پاسخ شما",
  resolved: "حل‌شده", closed: "بسته",
};
function statusLabel(value: string) {
  const status = supportStatuses.find((candidate) => candidate === value);
  return status ? labels[status] : "نامشخص";
}
const date = (value: Date) => new Intl.DateTimeFormat("fa-IR", {
  dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Tehran",
}).format(value);

export default async function InstituteSupportPage({ searchParams }: {
  searchParams: Promise<{ cursor?: string | string[]; status?: string | string[]; query?: string | string[]; new?: string | string[] }>;
}) {
  if (!process.env.DATABASE_URL || !process.env.BETTER_AUTH_SECRET || !process.env.BETTER_AUTH_URL) redirect("/login");
  const actor = await getServerAccessContext();
  if (!actor) redirect("/login");
  if (!actor.memberships.some((item) => item.role === "institute")) notFound();
  const { cursor, status: rawStatus, query: rawQuery, new: create } = await searchParams;
  if (Array.isArray(cursor) || Array.isArray(rawStatus) || Array.isArray(rawQuery) || Array.isArray(create)) notFound();
  const query = rawQuery?.trim() ?? "";
  const status = supportStatuses.find((value) => value === rawStatus);
  if (query.length > 200 || (rawStatus && !status) || (create && create !== "1")) notFound();
  const result = await listRequesterTechnicalSupportTickets(actor.userId, cursor, { query, status });
  if (!result || result.invalidCursor) notFound();
  const href = (nextCursor?: string) => {
    const params = new URLSearchParams();
    if (query) params.set("query", query);
    if (status) params.set("status", status);
    if (nextCursor) params.set("cursor", nextCursor);
    return "/institute/support" + (params.size ? "?" + params.toString() : "");
  };
  return <main id="main-content" dir="rtl" className="min-h-screen bg-[#f8f7fc]">
    <header className="flex min-h-[72px] flex-wrap items-center justify-between gap-4 border-b border-[#e5e1ed] bg-white px-5 py-4 md:px-8">
      <span className="rounded-lg bg-[#f0eefd] px-3 py-1.5 text-xs font-bold text-dena-brand">پنل آموزشگاه</span>
      <h1 className="text-xl font-bold text-dena-deep">پشتیبانی آنلاین مؤسسه</h1>
    </header>
    <div className="space-y-6 p-5 md:p-8">
    <div className="space-y-3">
      <Link href="/institute" className="text-sm font-bold text-dena-brand hover:underline">بازگشت به داشبورد</Link>
      <p className="text-sm leading-7 text-dena-muted">درخواست‌های فنی متعلق به حساب فعلی؛ این بخش صندوق مشترک مؤسسه نیست.</p>
      <div className="flex flex-wrap gap-3">
        <Link href="/institute/support?new=1" className={buttonClassName()}>ایجاد درخواست جدید</Link>
        <Link href="/institute/notifications" className={buttonClassName("secondary")}>اعلان‌ها</Link>
      </div>
    </div>
    {create === "1" ? <Card className="mx-auto max-w-3xl space-y-4 rounded-xl">
      <h2 className="text-lg font-extrabold">ثبت درخواست جدید پشتیبانی</h2>
      <TicketCreateForm />
      <Link href="/institute/support" className="text-sm font-bold text-dena-brand hover:underline">بازگشت به فهرست درخواست‌ها</Link>
    </Card> : <>
      <form method="get" action="/institute/support" role="search" className="flex flex-wrap items-end gap-3 rounded-xl border border-dena-border bg-white p-4">
        <div className="min-w-0 basis-full sm:basis-[220px] sm:flex-1">
          <label htmlFor="support-query" className="block text-sm font-bold">جست‌وجو در موضوع درخواست</label>
          <input id="support-query" name="query" type="search" maxLength={200} defaultValue={query} className="mt-2 min-h-11 w-full rounded-lg border border-dena-border px-3" />
        </div>
        <div>
          <label htmlFor="support-status" className="block text-sm font-bold">وضعیت درخواست</label>
          <select id="support-status" name="status" defaultValue={status ?? ""} className="mt-2 min-h-11 rounded-lg border border-dena-border bg-white px-3">
            <option value="">همه وضعیت‌ها</option>
            {supportStatuses.map((value) => <option key={value} value={value}>{labels[value]}</option>)}
          </select>
        </div>
        <button type="submit" className={buttonClassName()}>اعمال فیلتر</button>
        <Link href="/institute/support" className={buttonClassName("secondary")}>پاک‌کردن فیلترها</Link>
      </form>
      <section aria-labelledby="institute-support-list" className="overflow-hidden rounded-xl border border-dena-border bg-white">
        <h2 id="institute-support-list" className="border-b border-dena-border bg-dena-bg px-5 py-4 text-lg font-extrabold">درخواست‌های من</h2>
        {result.tickets.length ? result.tickets.map((ticket) => <article key={ticket.id} className="space-y-3 border-b border-dena-border p-5 last:border-b-0">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <Link href={"/support/" + ticket.id} className="min-w-0 break-words font-bold text-dena-brand hover:underline">{ticket.subject}</Link>
            <span className="rounded-md bg-dena-lavender px-3 py-1 text-xs font-bold text-dena-deep">وضعیت: {statusLabel(ticket.status)}</span>
          </div>
          <p className="text-sm text-dena-muted">تاریخ ایجاد: <time dateTime={ticket.createdAt.toISOString()}>{date(ticket.createdAt)}</time> · آخرین به‌روزرسانی: <time dateTime={ticket.updatedAt.toISOString()}>{date(ticket.updatedAt)}</time></p>
          <p className="text-xs text-dena-muted">مهلت پاسخ: {ticket.firstRespondedAt ? "پاسخ داده شده" : date(ticket.firstResponseDueAt)}
            {ticket.status === "waiting_requester" ? " · زمان SLA حل تا پاسخ شما متوقف است" : ticket.status !== "resolved" && ticket.status !== "closed" ? " · مهلت حل: " + date(ticket.resolutionDueAt) : null}
          </p>
        </article>) : <div className="p-8 text-center"><p className="text-sm text-dena-muted">درخواستی برای نمایش پیدا نشد.</p></div>}
      </section>
      <nav aria-label="صفحه‌بندی درخواست‌ها" className="flex flex-wrap gap-3">
        {cursor && <Link href={href()} className={buttonClassName("secondary")}>تازه‌ترین درخواست‌ها</Link>}
        {result.nextCursor && <Link href={href(result.nextCursor)} className={buttonClassName("secondary")}>درخواست‌های قدیمی‌تر</Link>}
      </nav>
    </>}
    </div>
  </main>;
}
