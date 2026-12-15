import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { AdminShell } from "@/components/admin/admin-shell";
import { EliteServiceCommand } from "@/components/elite/service-command";
import { eliteServiceCategories, eliteServiceTitles } from "@/domain/access/elite-services";
import { getServerAccessContext } from "@/server/access/actor";
import { eliteSchedulesEnabled } from "@/server/elite/schedules";
import { eliteServicesEnabled, listAdminEliteServices } from "@/server/elite/services";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "فرصت‌های باشگاه نخبگان | دنا", robots: { index: false, follow: false } };
const base = "/admin/elite-intake/services";
const input = "mt-1 block min-h-11 w-full rounded-lg border border-dena-border p-2 text-sm";
const card = "min-w-0 space-y-3 rounded-xl border border-dena-border bg-white p-4 [overflow-wrap:anywhere]";

export default async function AdminEliteServicesPage({ searchParams }: {
  searchParams: Promise<{ cursor?: string | string[] }>;
}) {
  if (!eliteServicesEnabled()) notFound();
  if (!process.env.DATABASE_URL || !process.env.BETTER_AUTH_SECRET || !process.env.BETTER_AUTH_URL) redirect("/login");
  const actor = await getServerAccessContext();
  if (!actor) redirect("/login");
  if (!actor.memberships.some((entry) => entry.role === "admin")) notFound();
  const { cursor } = await searchParams;
  const snapshot = await listAdminEliteServices(actor.userId, typeof cursor === "string" ? cursor : undefined);
  if (!snapshot) notFound();

  return <AdminShell active="home" canHandleSupport={actor.memberships.some((m) => m.role === "admin" && m.canHandleTechnicalSupport)}>
    <main id="main-content" dir="rtl" className="mx-auto max-w-4xl space-y-5 p-4 md:p-6">
      <Link href="/admin/elite-intake" className="text-sm font-bold text-dena-brand">بازگشت به عضویت باشگاه</Link>
      <h1 className="text-xl font-extrabold">فرصت‌های باشگاه نخبگان</h1>
      {eliteSchedulesEnabled() && <Link href="/admin/elite-intake/services/schedules" className="inline-flex min-h-11 items-center font-bold text-dena-brand">زمان پیشنهادی درخواست‌های بررسی‌شده</Link>}
      <p>انتشار فقط امکان اعلام علاقه را به اعضای تأییدشده می‌دهد؛ هیچ خدمت، پرداخت یا همکاری تخصیص پیدا نمی‌کند.</p>
      <section className={card} aria-labelledby="create-elite-service">
        <h2 className="font-bold" id="create-elite-service">فرصت جدید</h2>
        <p className="text-sm text-dena-muted">اطلاعات شخصی یا راه تماس دانش‌آموزان را در توضیح وارد نکنید.</p>
        <EliteServiceCommand target="admin" fields={{ action: "create" }} label="ثبت پیش‌نویس فرصت">
          <label className="block">دستهٔ خدمت<select className={input} name="category" required>
            {eliteServiceCategories.map((key) => <option value={key} key={key}>{eliteServiceTitles[key]}</option>)}
          </select></label>
          <label className="block">عنوان فرصت<input className={input} name="title" required maxLength={100} /></label>
          <label className="block">توضیح فرصت<textarea className={input} name="description" rows={3} required maxLength={800} /></label>
        </EliteServiceCommand>
      </section>
      <section aria-labelledby="elite-catalogue" className="space-y-3">
        <h2 id="elite-catalogue" className="font-bold">فهرست فرصت‌ها</h2>
        {snapshot.items.length ? <ul className="space-y-3">{snapshot.items.map((offer) => <li className={card} key={offer.id}>
          <h3 className="font-bold">{offer.title}</h3>
          <p>{eliteServiceTitles[offer.category]} · {offer.published ? "منتشرشده برای اعضا" : "غیرفعال برای اعضا"}</p>
          <p className="whitespace-pre-wrap">{offer.description}</p>
          <EliteServiceCommand target="admin" fields={{ action: offer.published ? "close" : "publish", offerId: offer.id }}
            label={offer.published ? "بستن امکان درخواست" : "انتشار برای اعضا"} />
        </li>)}</ul> : <p>فرصتی در این صفحه نیست.</p>}
        {snapshot.next && <Link className="text-dena-brand" href={base + "?cursor=" + snapshot.next}>صفحهٔ بعد فرصت‌ها</Link>}
        {cursor && <Link className="block text-dena-brand" href={base}>صفحهٔ اول فرصت‌ها</Link>}
      </section>
      <section aria-labelledby="elite-queue" className="space-y-3">
        <h2 id="elite-queue" className="font-bold">درخواست‌های در انتظار بررسی</h2>
        <p>حداکثر ۵۰ مورد از قدیمی‌ترین درخواست‌های قابل بررسی. نتیجهٔ بررسی به معنی دریافت خدمت، دسترسی به دانش‌آموز یا استخدام نیست.</p>
        {snapshot.queue.length ? <ul className="space-y-3">{snapshot.queue.map((item) => <li className={card} key={item.id}>
          <h3 className="font-bold">{item.title}</h3>
          <p>{eliteServiceTitles[item.category]} · شمارهٔ درخواست: <bdi>{item.id}</bdi></p>
          <EliteServiceCommand target="admin" fields={{ action: "review", requestId: item.id }} label="ثبت نتیجهٔ بررسی">
            <label className="block">نتیجهٔ بررسی<select name="decision" className={input}>
              <option value="reviewed">بررسی شد</option>
              <option value="declined">رد درخواست</option>
            </select></label>
          </EliteServiceCommand>
        </li>)}</ul> : <p>درخواستی در صف نیست.</p>}
      </section>
    </main>
  </AdminShell>;
}
