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
  return <main id="main-content" dir="rtl" className="min-h-screen space-y-6 p-5 md:p-8">
    <header className="space-y-3">
      <Link href="/institute/support" className="text-sm font-bold text-dena-brand hover:underline">پشتیبانی مؤسسه</Link>
      <h1 className="text-2xl font-extrabold">اعلان‌ها</h1>
      <p className="text-sm leading-7 text-dena-muted">حداکثر ۵۰ اعلان اخیر مربوط به درخواست‌های پشتیبانی همین حساب. اعلان‌های عمومی سامانه از این منبع ارائه نمی‌شوند.</p>
    </header>
    <nav aria-label="فیلتر اعلان‌ها" className="flex flex-wrap gap-4 text-sm font-bold">
      <Link href="/institute/notifications" aria-current={tab !== "unread" ? "page" : undefined}>همه ({all.length.toLocaleString("fa-IR")})</Link>
      <Link href="/institute/notifications?tab=unread" aria-current={tab === "unread" ? "page" : undefined}>خوانده‌نشده ({unread.length.toLocaleString("fa-IR")})</Link>
    </nav>
    {unread.length > 0 && <InstituteNotificationReadControls ids={unread.map((item) => item.id)} label="علامت‌گذاری اعلان‌های نمایش‌داده‌شده به‌عنوان خوانده‌شده" />}
    <section aria-label="فهرست اعلان‌ها" className="rounded-xl border border-dena-border bg-white p-5">
      {shown.length ? <ul className="divide-y divide-dena-border">{shown.map((item) => <li key={item.id} className="space-y-2 py-4">
        <h2 className="font-bold">{labels[item.kind] ?? "اعلان پشتیبانی"}</h2>
        <Link href={"/support/" + item.ticketId} className="text-sm font-bold text-dena-brand hover:underline">{item.subject}</Link>
        <p className="text-xs text-dena-muted">{date(item.createdAt)} · {item.readAt ? "خوانده‌شده" : "خوانده‌نشده"}</p>
        {!item.readAt && <InstituteNotificationReadControls ids={[item.id]} label="خواندم" />}
      </li>)}</ul> : <p className="text-sm text-dena-muted">اعلانی برای نمایش پیدا نشد.</p>}
    </section>
  </main>;
}
