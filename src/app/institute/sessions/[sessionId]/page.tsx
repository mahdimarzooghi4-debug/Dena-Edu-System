import Link from "next/link";
import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { z } from "zod";
import { getServerAccessContext } from "@/server/access/actor";
import { getInstituteSessionAssets } from "@/server/institute/session-assets";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "جزئیات محتوا | دنا", robots: { index: false, follow: false } };

export default async function InstituteSessionDetailPage({ params, searchParams }: {
  params: Promise<{ sessionId: string }>;
  searchParams: Promise<{ courseId?: string | string[] }>;
}) {
  if (!process.env.DATABASE_URL || !process.env.BETTER_AUTH_SECRET || !process.env.BETTER_AUTH_URL) redirect("/login");
  const actor = await getServerAccessContext();
  if (!actor) redirect("/login");
  const instituteIds = [...new Set(actor.memberships.flatMap((item) =>
    item.role === "institute" ? [item.instituteId] : []))];
  const [{ sessionId }, { courseId }] = await Promise.all([params, searchParams]);
  if (!instituteIds.length || typeof courseId !== "string" ||
      !z.uuid().safeParse(courseId).success || !z.uuid().safeParse(sessionId).success) notFound();
  const { rows } = await getInstituteSessionAssets(actor.userId, instituteIds, { courseId, assetId: sessionId });
  const asset = rows[0];
  if (!asset) notFound();
  return <main id="main-content" dir="rtl" className="min-h-screen bg-[#f8f7fc]">
    <header className="flex min-h-[72px] flex-wrap items-center justify-between gap-3 border-b border-dena-border bg-white px-5 py-4 md:px-8">
      <h1 className="min-w-0 break-words text-xl font-extrabold text-dena-deep">{asset.title}</h1>
      <Link href={"/institute/sessions?courseId=" + encodeURIComponent(asset.courseId)} className="text-sm font-bold text-dena-brand hover:underline">بازگشت به فهرست محتوا</Link>
    </header>
    <div className="space-y-6 p-5 md:p-8">
    <section aria-label="جزئیات محتوای آموزشی" className="space-y-3 rounded-xl border border-dena-border bg-white p-5">
      <p className="text-sm font-bold text-dena-brand">جزئیات محتوای آموزشی</p>
      <p>دوره: <Link href={"/institute/courses/" + asset.courseId} className="font-bold text-dena-brand hover:underline">{asset.courseTitle}</Link></p>
      <p className="text-sm">وضعیت: {asset.status === "ready" ? "آماده" : "برداشته‌شده"}</p>
      <p className="text-sm text-dena-muted">تاریخ ثبت: {new Intl.DateTimeFormat("fa-IR", { dateStyle: "medium", timeZone: "Asia/Tehran" }).format(asset.createdAt)}</p>
    </section>
    <section className="space-y-3 rounded-xl border border-dena-border bg-white p-5">
      <h2 className="font-extrabold">محدوده دسترسی محتوا</h2>
      <p className="text-sm leading-7 text-dena-muted">این صفحه صرفاً نمای اطلاعات ویدئو است. پخش، دانلود، افزودن و ویرایش فایل در این بخش پشتیبانی نمی‌شود.</p>
      <p className="text-sm leading-7 text-dena-muted">مدت، مدرس جلسه، جزوه، شماره ترتیب و آمار تماشا از اطلاعات فعلی این محتوا قابل استنتاج نیستند.</p>
    </section>
  </div>
  </main>;
}
