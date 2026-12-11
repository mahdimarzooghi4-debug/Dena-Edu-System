import Link from "next/link";
import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { getServerAccessContext } from "@/server/access/actor";
import { listTechnicalSupportNotifications } from "@/server/support/tickets";
import { InstituteNotificationReadControls } from "@/components/institute/notification-read-controls";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "اعلان‌ها | دنا", robots: { index: false, follow: false } };
const labels: Record<string, string> = {
  ticket_created: "درخواست پشتیبانی ثبت شد", requester_replied: "پیام جدید در درخواست پشتیبانی",
  support_replied: "پاسخ پشتیبانی دریافت شد", ticket_updated: "وضعیت درخواست پشتیبانی تغییر کرد",
  attachment_added: "پیوست جدید به درخواست افزوده شد", attachment_scanned: "بررسی پیوست تکمیل شد",
};
const date = (value: Date) => new Intl.DateTimeFormat("fa-IR", {
  dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Tehran",
}).format(value);

export default async function InstituteNotificationsPage({ searchParams }: {
  searchParams: Promise<{ tab?: string | string[] }>;
}) {
  if (!process.env.DATABASE_URL || !process.env.BETTER_AUTH_SECRET || !process.env.BETTER_AUTH_URL) redirect("/login");
  const actor = await getServerAccessContext();
  if (!actor) redirect("/login");
  if (!actor.memberships.some((item) => item.role === "institute")) notFound();
  const { tab } = await searchParams;
  if (Array.isArray(tab) || (tab && tab !== "all" && tab !== "unread")) notFound();
  const all = await listTechnicalSupportNotifications(actor.userId, true);
  if (!all) notFound();
  const unread = all.filter((item) => !item.readAt);
  const shown = tab === "unread" ? unread : all;
  return <main id="main-content" dir="rtl" className="min-h-screen bg-[#f8f7fc]">
    <header className="flex min-h-[80px] flex-wrap items-center justify-between gap-4 border-b border-[#e5e1ed] bg-white px-5 py-5 md:px-10">
      <span className="rounded-lg bg-[#f0eefd] px-3 py-1.5 text-xs font-bold text-dena-brand">پنل آموزشگاه</span>
      <h1 className="text-xl font-bold text-dena-deep">اعلان‌ها</h1>
    </header>
    <div className="space-y-6 p-5 md:p-10">
      <p className="text-sm leading-7 text-dena-muted">حداکثر ۵۰ اعلان اخیر مربوط به درخواست‌های پشتیبانی همین حساب. اعلان‌های عمومی سامانه از این منبع ارائه نمی‌شوند.</p>
      <Link href="/institute/support" className="inline-flex text-sm font-bold text-dena-brand hover:underline">پشتیبانی مؤسسه</Link>
      <div className="flex flex-wrap items-center justify-between gap-4">
        <nav aria-label="فیلتر اعلان‌ها" className="flex flex-wrap gap-1 rounded-xl bg-white p-1 text-sm font-bold">
          {([{ id: "all", label: "همه", count: all.length }, { id: "unread", label: "خوانده‌نشده", count: unread.length }] as const).map((item) => {
            const active = (tab ?? "all") === item.id || (!tab && item.id === "all");
            return <Link key={item.id} href={item.id === "all" ? "/institute/notifications" : "/institute/notifications?tab=unread"}
              aria-current={active ? "page" : undefined}
              className={active ? "rounded-lg bg-[#f0eefd] px-4 py-2 text-dena-brand" : "rounded-lg px-4 py-2 text-dena-muted hover:bg-dena-bg"}>
              {item.label} ({item.count.toLocaleString("fa-IR")})
            </Link>;
          })}
        </nav>
        {unread.length > 0 && <InstituteNotificationReadControls ids={unread.map((item) => item.id)} label="علامت‌گذاری اعلان‌های نمایش‌داده‌شده به‌عنوان خوانده‌شده" />}
      </div>
      <section aria-label="فهرست اعلان‌ها" className="overflow-hidden rounded-xl border border-dena-border bg-white">
        {shown.length ? <ul className="divide-y divide-dena-border">{shown.map((item) => <li key={item.id} className="flex flex-wrap items-start justify-between gap-4 p-5">
          <div className="min-w-0 flex-1 space-y-2 break-words">
            <h2 className="flex items-center gap-2 font-bold text-dena-deep">
              {!item.readAt && <span aria-hidden="true" className="size-2 shrink-0 rounded-full bg-dena-brand" />}
              {labels[item.kind] ?? "اعلان پشتیبانی"}
            </h2>
            <Link href={"/support/" + item.ticketId} className="text-sm font-bold text-dena-brand hover:underline">{item.subject}</Link>
            <p className="text-xs text-dena-muted"><time dateTime={item.createdAt.toISOString()}>{date(item.createdAt)}</time> · {item.readAt ? "خوانده‌شده" : "خوانده‌نشده"}</p>
          </div>
          {!item.readAt && <InstituteNotificationReadControls ids={[item.id]} label="خواندم" />}
        </li>)}</ul> : <div className="px-5 py-12 text-center">
          <h2 className="font-bold text-dena-deep">اعلانی برای نمایش پیدا نشد.</h2>
          <p className="mt-2 text-sm leading-7 text-dena-muted">اعلان‌های مجاز پشتیبانی پس از ثبت یا تغییر درخواست در این صفحه نمایش داده می‌شوند.</p>
        </div>}
      </section>
    </div>
  </main>;
}
