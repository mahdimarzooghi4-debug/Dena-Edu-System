import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { z } from "zod";
import { Card } from "@/components/ui/card";
import { getServerAccessContext } from "@/server/access/actor";
import { counselingCasesEnabled, listOwnCounselingCases } from "@/server/institute/counseling-cases";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "پرونده‌های مشاورهٔ من | دنا", robots: { index: false, follow: false } };
type Search = { before?: string | string[] };

export default async function MyCounselingCasesPage({ searchParams }: { searchParams: Promise<Search> }) {
  if (!counselingCasesEnabled()) notFound();
  if (!process.env.DATABASE_URL || !process.env.BETTER_AUTH_SECRET || !process.env.BETTER_AUTH_URL) redirect("/login");
  const actor = await getServerAccessContext();
  if (!actor) redirect("/login");
  if (!actor.memberships.some((m) => m.role === "student")) notFound();
  const { before } = await searchParams;
  if (before !== undefined && !z.uuid().safeParse(before).success) notFound();
  const { items, next } = await listOwnCounselingCases(actor.userId, typeof before === "string" ? before : undefined);
  const date = new Intl.DateTimeFormat("fa-IR", { dateStyle: "long", timeStyle: "short", timeZone: "Asia/Tehran" });
  const href = "/account/independent-educator/counseling-cases";
  return <main id="main-content" dir="rtl" className="mx-auto max-w-4xl space-y-4 p-5">
    <Link href="/account/independent-educator" className="text-sm font-bold text-dena-brand">بازگشت به همکاری‌ها</Link>
    <h1 className="text-xl font-extrabold">پرونده‌های مشاورهٔ من</h1>
    <p>فقط پرونده‌های فعالِ تخصیص‌یافته به حساب خودتان نمایش داده می‌شوند. این صفحه مجوز تماس یا دریافت فایل نیست.</p>
    {!items.length ? <Card className="p-5">پروندهٔ تخصیص‌یافتهٔ فعالی در این صفحه نیست.</Card> : <ul className="space-y-3">
      {items.map((item) => <li key={item.id}><Card className="space-y-2 p-4">
        <h2 className="text-lg font-bold">{item.title}</h2>
        <p>مؤسسه: {item.instituteName}</p>
        <p>کد پرونده: <bdi>{item.orderId.slice(0, 8)}</bdi></p>
        <p>زمان تخصیص: {date.format(item.assignedAt)}</p>
        {item.scheduledAt && <p>زمان جلسهٔ ثبت‌شده: {date.format(item.scheduledAt)}</p>}
      </Card></li>)}
    </ul>}
    <nav aria-label="صفحه‌های پرونده‌ها" className="flex flex-wrap gap-4 text-sm font-bold text-dena-brand">
      {before && <Link href={href}>بازگشت به تازه‌ترین پرونده‌ها</Link>}
      {next && <Link href={href + "?before=" + encodeURIComponent(next)}>پرونده‌های قدیمی‌تر</Link>}
    </nav>
  </main>;
}
