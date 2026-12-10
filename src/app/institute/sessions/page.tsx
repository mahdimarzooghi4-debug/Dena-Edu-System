import Link from "next/link";
import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { z } from "zod";
import { buttonClassName } from "@/components/ui/button";
import { getServerAccessContext } from "@/server/access/actor";
import { getInstituteCourseDetail } from "@/server/institute/course-detail";
import { getInstituteSessionAssets } from "@/server/institute/session-assets";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "جلسات و محتوا | دنا", robots: { index: false, follow: false } };

export default async function InstituteSessionsPage({ searchParams }: {
  searchParams: Promise<{ courseId?: string | string[]; query?: string | string[]; status?: string | string[]; cursor?: string | string[] }>;
}) {
  if (!process.env.DATABASE_URL || !process.env.BETTER_AUTH_SECRET || !process.env.BETTER_AUTH_URL) redirect("/login");
  const actor = await getServerAccessContext();
  if (!actor) redirect("/login");
  const instituteIds = [...new Set(actor.memberships.flatMap((item) =>
    item.role === "institute" ? [item.instituteId] : []))];
  if (!instituteIds.length) notFound();
  const { courseId, query: rawQuery, status: rawStatus, cursor } = await searchParams;
  if (Array.isArray(courseId) || Array.isArray(rawQuery) || Array.isArray(rawStatus) || Array.isArray(cursor)) notFound();
  const query = rawQuery?.trim() ?? "";
  if (query.length > 200 || (courseId && !z.uuid().safeParse(courseId).success) ||
      (cursor && !z.uuid().safeParse(cursor).success)) notFound();
  const status = rawStatus === "ready" || rawStatus === "withdrawn" ? rawStatus : undefined;
  if (rawStatus && !status) notFound();
  const course = courseId ? await getInstituteCourseDetail(actor.userId, instituteIds, courseId) : null;
  if (courseId && (!course || course.supervisionStatus !== "approved")) notFound();
  const result = await getInstituteSessionAssets(actor.userId, instituteIds, { courseId, query, status, cursor });
  const href = (nextCursor?: string) => {
    const params = new URLSearchParams();
    if (courseId) params.set("courseId", courseId);
    if (query) params.set("query", query);
    if (status) params.set("status", status);
    if (nextCursor) params.set("cursor", nextCursor);
    return "/institute/sessions" + (params.size ? "?" + params.toString() : "");
  };
  return <main id="main-content" dir="rtl" className="min-h-screen bg-[#f8f7fc]">
    <header className="flex min-h-[72px] flex-wrap items-center justify-between gap-4 border-b border-[#e5e1ed] bg-white px-5 py-4 md:px-8">
      <h1 className="text-xl font-extrabold text-dena-deep">جلسات و محتوا</h1>
      <Link href="/account" className="rounded-lg border border-dena-border bg-dena-bg px-4 py-2 text-sm font-bold text-dena-brand">حساب من</Link>
    </header>
    <div className="space-y-6 p-5 md:p-8">
    <div className="space-y-3">
      <Link href="/institute/courses" className="text-sm font-bold text-dena-brand hover:underline">مشاهده دوره‌ها</Link>
      <p className="text-sm leading-7 text-dena-muted">اطلاعات ویدئوهای ثبت‌شده در دوره‌های دارای نظارت تأییدشدهٔ مؤسسه.</p>
      {course && <p className="font-bold">دوره: {course.title}</p>}
    </div>
    <form action="/institute/sessions" method="get" role="search" className="flex flex-wrap items-end gap-3 rounded-xl border border-dena-border bg-white p-4">
      {courseId && <input type="hidden" name="courseId" value={courseId} />}
      <div className="min-w-0 basis-full sm:basis-[220px] sm:flex-1">
        <label htmlFor="session-query" className="block text-sm font-bold">جست‌وجو در محتوا</label>
        <input id="session-query" name="query" type="search" maxLength={200} defaultValue={query} className="mt-2 min-h-11 w-full rounded-lg border border-dena-border px-3" />
      </div>
      <div>
        <label htmlFor="session-status" className="block text-sm font-bold">وضعیت محتوا</label>
        <select id="session-status" name="status" defaultValue={status ?? ""} className="mt-2 min-h-11 rounded-lg border border-dena-border bg-white px-3">
          <option value="">همه وضعیت‌ها</option><option value="ready">آماده</option><option value="withdrawn">برداشته‌شده</option>
        </select>
      </div>
      <button type="submit" className={buttonClassName()}>اعمال فیلتر</button>
      <Link href="/institute/sessions" className={buttonClassName("secondary")}>همه دوره‌ها و پاک‌کردن فیلترها</Link>
    </form>
    <section aria-labelledby="session-list" className="overflow-hidden rounded-xl border border-dena-border bg-white">
      <h2 id="session-list" className="border-b border-dena-border bg-dena-bg p-4 font-extrabold">فهرست جلسات و محتوا</h2>
      {result.rows.length ? <ul className="divide-y divide-dena-border">
        {result.rows.map((asset) => <li key={asset.assetId} className="flex flex-wrap items-center justify-between gap-3 p-4">
          <div className="min-w-0 break-words"><h3 className="font-bold">{asset.title}</h3><p className="text-xs text-dena-muted">{asset.courseTitle}</p></div>
          <span className="rounded-md bg-dena-lavender px-3 py-1 text-xs font-bold text-dena-deep">{asset.status === "ready" ? "آماده" : "برداشته‌شده"}</span>
          <Link href={"/institute/sessions/" + asset.assetId + "?courseId=" + encodeURIComponent(asset.courseId)} className="font-bold text-dena-brand hover:underline">جزئیات محتوا</Link>
        </li>)}
      </ul> : <p className="p-6 text-sm text-dena-muted">محتوایی برای نمایش پیدا نشد.</p>}
    </section>
    <nav aria-label="صفحه‌بندی محتوا" className="flex flex-wrap gap-3">
      {cursor && <Link href={href()} className={buttonClassName("secondary")}>صفحهٔ نخست</Link>}
      {result.nextCursor && <Link href={href(result.nextCursor)} className={buttonClassName("secondary")}>صفحهٔ بعد</Link>}
    </nav>
    <p className="text-xs leading-7 text-dena-muted">حداکثر ۲۰ ویدئو در هر صفحه. این نما فقط اطلاعات ثبت‌شده را نشان می‌دهد؛ افزودن، ویرایش، پخش یا دریافت فایل خصوصی از این بخش مجاز نیست. شماره و مدت جلسه استنتاج نمی‌شود.</p>
    </div>
  </main>;
}
