import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { AdminShell } from "@/components/admin/admin-shell";
import { EliteDecisionForm } from "@/components/admin/elite-decision-form";
import { EliteIntakeAction } from "@/components/student/elite-intake-action";
import { getServerAccessContext } from "@/server/access/actor";
import { eliteIntakeEnabled, listPendingEliteIntake } from "@/server/elite/intake";
import { eliteServicesEnabled } from "@/server/elite/services";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "درخواست‌های باشگاه نخبگان | دنا", robots: { index: false, follow: false } };

export default async function AdminEliteIntakePage() {
  if (!eliteIntakeEnabled()) notFound();
  if (!process.env.DATABASE_URL || !process.env.BETTER_AUTH_SECRET || !process.env.BETTER_AUTH_URL) redirect("/login");
  const actor = await getServerAccessContext();
  if (!actor) redirect("/login");
  if (!actor.memberships.some((membership) => membership.role === "admin")) notFound();
  const queue = await listPendingEliteIntake(actor.userId);
  const format = new Intl.DateTimeFormat("fa-IR", { dateStyle: "long", timeZone: "Asia/Tehran" });
  return (
    <AdminShell active="home" canHandleSupport={actor.memberships.some((m) => m.role === "admin" && m.canHandleTechnicalSupport)}>
      <main id="main-content" dir="rtl" className="mx-auto max-w-4xl space-y-4 p-5">
        <h1 className="text-xl font-extrabold">درخواست‌های باشگاه نخبگان</h1>
        {eliteServicesEnabled() && <Link href="/admin/elite-intake/services" className="inline-flex min-h-11 items-center font-bold text-dena-brand">مدیریت فرصت‌های باشگاه</Link>}
        <p>درخواست‌های در انتظار تصمیم نهایی را بررسی کنید. پذیرش فقط عضویت باشگاه را ثبت می‌کند و حمایتی اختصاص نمی‌دهد.</p>
        {!queue.length ? <p>درخواستی در صف نیست.</p> : (
          <ul className="space-y-3">{queue.map((item) => (
            <li key={item.id} className="space-y-2 rounded-xl border border-dena-border bg-white p-4">
              <p>شمارهٔ پیگیری: <bdi>{item.id}</bdi></p>
              <p>زمان درخواست: {format.format(item.submittedAt)}</p>
              {item.status === "submitted" ? <EliteIntakeAction endpoint={`/api/admin/elite-intake/${item.id}/review`} label="ثبت بررسی" />
                : <p>بررسی ثبت شد؛ تصمیم نهایی هنوز ثبت نشده است.</p>}
              <EliteDecisionForm applicationId={item.id} />
            </li>
          ))}</ul>
        )}
      </main>
    </AdminShell>
  );
}
