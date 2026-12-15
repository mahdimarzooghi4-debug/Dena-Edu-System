import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { AdminShell } from "@/components/admin/admin-shell";
import { EliteServiceCommand } from "@/components/elite/service-command";
import { eliteServiceTitles } from "@/domain/access/elite-services";
import { eliteTehranZone } from "@/domain/access/elite-service-schedule";
import { getServerAccessContext } from "@/server/access/actor";
import { eliteScheduleResponsesEnabled, eliteSchedulesEnabled, listAdminEliteScheduleTargets } from "@/server/elite/schedules";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "زمان پیشنهادی خدمات باشگاه | دنا", robots: { index: false, follow: false } };
const base = "/admin/elite-intake/services/schedules";
const display = new Intl.DateTimeFormat("fa-IR", { dateStyle: "long", timeStyle: "short", timeZone: eliteTehranZone });

export default async function AdminEliteServiceSchedules({ searchParams }: {
  searchParams: Promise<{ cursor?: string | string[] }>;
}) {
  if (!eliteSchedulesEnabled()) notFound();
  if (!process.env.DATABASE_URL || !process.env.BETTER_AUTH_SECRET || !process.env.BETTER_AUTH_URL) redirect("/login");
  const actor = await getServerAccessContext();
  if (!actor) redirect("/login");
  if (!actor.memberships.some((entry) => entry.role === "admin")) notFound();
  const { cursor } = await searchParams;
  const snapshot = await listAdminEliteScheduleTargets(actor.userId, typeof cursor === "string" ? cursor : undefined);
  if (!snapshot) notFound();

  return <AdminShell active="home" canHandleSupport={actor.memberships.some((m) => m.role === "admin" && m.canHandleTechnicalSupport)}>
    <main id="main-content" dir="rtl" className="mx-auto max-w-4xl space-y-5 p-4 md:p-6">
      <Link href="/admin/elite-intake/services" className="text-sm font-bold text-dena-brand">بازگشت به فرصت‌های باشگاه</Link>
      <h1 className="text-xl font-extrabold">زمان پیشنهادی خدمات باشگاه</h1>
      <p>فقط برای درخواست بررسی‌شدهٔ عضو فعال. ثبت زمان، رزرو، ثبت حضور یا تحویل خدمت نیست و پیامی نمی‌فرستد.</p>
      {!snapshot.items.length ? <p>درخواست قابل زمان‌بندی در این صفحه نیست.</p> :
        <ul className="space-y-3">{snapshot.items.map((row) => {
          const fields = { requestId: row.id, expectedRevision: String(row.revision ?? 0) };
          const current = Boolean(row.startsAt);
          return <li key={row.id} className="min-w-0 space-y-3 rounded-xl border border-dena-border bg-white p-4 [overflow-wrap:anywhere]">
            <h2 className="font-bold">{row.title}</h2>
            <p>{eliteServiceTitles[row.category]} · شمارهٔ درخواست: <bdi>{row.id}</bdi></p>
            {row.startsAt ? <p>زمان پیشنهادی: <time dateTime={row.startsAt.toISOString()}>{display.format(row.startsAt)}</time> به وقت تهران</p>
              : row.action === "cancel" ? <p>زمان پیشنهادی لغو شده است.</p> : <p>هنوز زمانی ثبت نشده است.</p>}
            {eliteScheduleResponsesEnabled() && row.decision && <p>پاسخ عضو به همین زمان: {row.decision === "accepted" ? "پذیرفته شد" : "پذیرفته نشد"}</p>}
            <EliteServiceCommand target="admin" scope="schedules"
              fields={{ ...fields, action: current ? "reschedule" : "schedule" }} label={current ? "تغییر زمان پیشنهادی" : "ثبت زمان پیشنهادی"}>
              <label className="block text-sm">تاریخ میلادی و ساعت پیشنهادی (وقت تهران)
                <input dir="ltr" type="datetime-local" required name="tehranTime" className="mt-1 block min-h-11 max-w-full rounded-lg border border-dena-border p-2" />
              </label>
            </EliteServiceCommand>
            {current && <EliteServiceCommand target="admin" scope="schedules"
              fields={{ ...fields, action: "cancel" }} label="لغو زمان پیشنهادی" />}
          </li>;
        })}</ul>}
      <nav aria-label="صفحه‌های زمان پیشنهادی" className="flex flex-wrap gap-4 text-sm">
        {snapshot.next && <Link className="text-dena-brand" href={base + "?cursor=" + snapshot.next}>صفحهٔ بعد</Link>}
        {cursor && <Link className="text-dena-brand" href={base}>صفحهٔ اول</Link>}
      </nav>
    </main>
  </AdminShell>;
}
