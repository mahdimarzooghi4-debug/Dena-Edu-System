import Link from "next/link";
import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { Card } from "../../../components/ui/card";
import { IndependentEducatorQueue } from "../../../components/institute/independent-educator-queue";
import { getServerAccessContext } from "../../../server/access/actor";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  title: "همکاران مستقل | پنل مؤسسه", robots: { index: false, follow: false },
};

export default async function InstituteEducatorsPage() {
  if (!process.env.DATABASE_URL || !process.env.BETTER_AUTH_SECRET ||
      !process.env.BETTER_AUTH_URL) redirect("/login");
  const actor = await getServerAccessContext();
  if (!actor) redirect("/login");
  if (!actor.memberships.some((item) => item.role === "institute")) {
    notFound();
  }
  return (
    <main id="main-content" dir="rtl" className="min-h-screen bg-[#f8f7fc]">
      <header className="flex min-h-[72px] flex-wrap items-center justify-between gap-4 border-b border-dena-border bg-white px-5 py-4 md:px-8">
        <h1 className="min-w-0 break-words text-xl font-extrabold text-dena-deep">همکاران مستقل مؤسسه</h1>
        <Link href="/institute" className="text-sm font-bold text-dena-brand hover:underline">داشبورد مؤسسه</Link>
      </header>
      <div className="min-w-0 space-y-6 p-5 md:p-8">
      <section className="rounded-xl border border-dena-border bg-white p-5 md:p-6">
        <p className="text-sm font-bold text-dena-brand">درخواست‌های همکاری</p>
        
        <p className="mt-2 text-sm leading-8 text-dena-muted">
          درخواست‌ها فقط برای مؤسسه‌های تحت دسترسی شما نمایش داده می‌شوند. پذیرش، رابطهٔ همکاری را ثبت می‌کند؛
          مجوز مستقل یا دسترسی دوره ایجاد نمی‌کند.
        </p>
      </section>
      <Card className="rounded-xl p-5 md:p-6"><IndependentEducatorQueue /></Card>
    </div>
    </main>
  );
}
