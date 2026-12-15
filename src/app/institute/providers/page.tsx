import Link from "next/link";
import { z } from "zod";
import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { Card } from "../../../components/ui/card";
import { SupervisionQueue } from "../../../components/institute/supervision-queue";
import { getServerAccessContext } from "../../../server/access/actor";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  title: "نظارت بر دوره‌های ارائه‌دهندگان | دنا",
  robots: { index: false, follow: false },
};

export default async function InstituteProvidersPage({ searchParams }: {
  searchParams: Promise<{ before?: string | string[]; status?: string | string[] }>;
}) {
  if (!process.env.DATABASE_URL || !process.env.BETTER_AUTH_SECRET ||
      !process.env.BETTER_AUTH_URL) redirect("/login");
  const actor = await getServerAccessContext();
  if (!actor) redirect("/login");
  const ids = [...new Set(actor.memberships.flatMap((item) =>
    item.role === "institute" ? [item.instituteId] : []))];
  if (!ids.length) notFound();
  const raw = await searchParams;
  const parsed = z.object({
    before: z.uuid().optional(),
    status: z.enum(["requested", "approved", "revoked"]).optional(),
  }).safeParse(raw);
  if (!parsed.success) notFound();
  const { before, status } = parsed.data;
  return (
    <main id="main-content" dir="rtl" className="min-h-screen bg-[#f8f7fc]">
      <header className="flex min-h-[72px] flex-wrap items-center justify-between gap-4 border-b border-dena-border bg-white px-5 py-4 md:px-8">
        <h1 className="min-w-0 break-words text-xl font-extrabold text-dena-deep">درخواست‌های دوره‌های ارائه‌دهندگان</h1>
        <Link href="/institute" className="text-sm font-bold text-dena-brand hover:underline">داشبورد مؤسسه</Link>
      </header>
      <div className="min-w-0 space-y-6 p-5 md:p-8">
      <Link href="/account" className="text-sm font-bold text-dena-brand hover:underline">
        بازگشت به حساب من
      </Link>
      <Card className="rounded-xl p-5 md:p-6">
        <p className="text-sm font-bold text-dena-brand">مؤسسه ناظر دنا</p>
        
        <p className="mb-7 mt-3 text-sm leading-8 text-dena-muted">
          فقط دوره‌های مربوط به مؤسسه‌های تحت اختیار شما نمایش داده می‌شوند.
          تأیید یا لغو برای هر دوره جداگانه و همراه با دلیل ثبت می‌شود.
          این تأیید، مجوز رسمی آموزشی از سوی دنا محسوب نمی‌شود.
        </p>
        <SupervisionQueue key={`${status ?? "all"}:${before ?? "first"}`} instituteIds={ids} before={before} status={status} />
      </Card>
    </div>
    </main>
  );
}
