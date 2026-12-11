import Link from "next/link";
import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { z } from "zod";
import { buttonClassName } from "@/components/ui/button";
import { getServerAccessContext } from "@/server/access/actor";
import { getInstituteMembershipDirectory } from "@/server/institute/access-directory";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "اعضا و دسترسی‌ها | دنا", robots: { index: false, follow: false } };
const labels = { active: "فعال", suspended: "تعلیق‌شده", revoked: "لغوشده" } as const;

export default async function InstituteAccessPage({ searchParams }: {
  searchParams: Promise<{ query?: string | string[]; status?: string | string[]; cursor?: string | string[] }>;
}) {
  if (!process.env.DATABASE_URL || !process.env.BETTER_AUTH_SECRET || !process.env.BETTER_AUTH_URL) redirect("/login");
  const actor = await getServerAccessContext();
  if (!actor) redirect("/login");
  const instituteIds = [...new Set(actor.memberships.flatMap((item) =>
    item.role === "institute" ? [item.instituteId] : []))];
  if (!instituteIds.length) notFound();
  const { query: rawQuery, status: rawStatus, cursor } = await searchParams;
  if (Array.isArray(rawQuery) || Array.isArray(rawStatus) || Array.isArray(cursor)) notFound();
  const query = rawQuery?.trim() ?? "";
  if (query.length > 200 || (cursor && !z.uuid().safeParse(cursor).success)) notFound();
  const status = rawStatus === "active" || rawStatus === "suspended" || rawStatus === "revoked" ? rawStatus : undefined;
  if (rawStatus && !status) notFound();
  const result = await getInstituteMembershipDirectory(actor.userId, instituteIds, { query, status, cursor });
  const href = (nextCursor?: string) => {
    const params = new URLSearchParams();
    if (query) params.set("query", query);
    if (status) params.set("status", status);
    if (nextCursor) params.set("cursor", nextCursor);
    return "/institute/access" + (params.size ? "?" + params.toString() : "");
  };
  return <main id="main-content" dir="rtl" className="min-h-screen bg-[#f8f7fc]">
    <header className="flex min-h-[72px] flex-wrap items-center justify-between gap-4 border-b border-dena-border bg-white px-5 py-4 md:px-8">
      <h1 className="text-xl font-extrabold text-dena-deep">اعضا و دسترسی‌های مؤسسه</h1>
      <Link href="/account" className="rounded-lg border border-dena-border bg-dena-bg px-4 py-2 text-sm font-bold text-dena-brand">حساب من</Link>
    </header>
    <div className="space-y-6 p-5 md:p-8">
    <div className="flex flex-wrap items-center justify-between gap-4">
      <Link href="/institute" className="text-sm font-bold text-dena-brand hover:underline">بازگشت به داشبورد</Link>
      <p className="text-sm leading-7 text-dena-muted">نمای خواندنی عضویت‌های واقعی در مؤسسه‌هایی که حساب شما در آن‌ها عضویت فعال دارد.</p>
    </div>
    <form action="/institute/access" method="get" role="search" className="flex flex-wrap items-end gap-3 rounded-xl border border-dena-border bg-white p-4">
      <div className="min-w-0 basis-full sm:basis-[220px] sm:flex-1">
        <label htmlFor="access-query" className="block text-sm font-bold">جست‌وجوی نام عضو</label>
        <input id="access-query" name="query" type="search" maxLength={200} defaultValue={query} className="mt-2 min-h-11 w-full rounded-lg border border-dena-border px-3" />
      </div>
      <div>
        <label htmlFor="access-status" className="block text-sm font-bold">وضعیت عضویت</label>
        <select id="access-status" name="status" defaultValue={status ?? ""} className="mt-2 min-h-11 rounded-lg border border-dena-border bg-white px-3">
          <option value="">همه وضعیت‌ها</option>
          <option value="active">فعال</option><option value="suspended">تعلیق‌شده</option><option value="revoked">لغوشده</option>
        </select>
      </div>
      <button type="submit" className={buttonClassName()}>اعمال فیلتر</button>
      <Link href="/institute/access" className={buttonClassName("secondary")}>پاک‌کردن فیلترها</Link>
    </form>
    <section aria-labelledby="membership-directory" className="overflow-hidden rounded-xl border border-dena-border bg-white">
      <h2 id="membership-directory" className="border-b border-dena-border bg-dena-bg p-4 font-extrabold">فهرست اعضای مؤسسه</h2>
      {result.rows.length ? <div className="overflow-x-auto">
        <table className="w-full min-w-[560px] text-right text-sm">
          <thead className="bg-dena-bg"><tr>
            <th scope="col" className="p-4">نام عضو</th><th scope="col" className="p-4">مؤسسه</th>
            <th scope="col" className="p-4">نقش</th><th scope="col" className="p-4">وضعیت عضویت</th>
          </tr></thead>
          <tbody>{result.rows.map((row) => <tr key={row.membershipId} className="border-t border-dena-border">
            <th scope="row" className="p-4">{row.name}</th>
            <td className="p-4">{row.instituteName}</td>
            <td className="p-4">عضو مؤسسه</td>
            <td className="p-4">{labels[row.status]}</td>
          </tr>)}</tbody>
        </table>
      </div> : <p className="p-6 text-sm text-dena-muted">عضوی برای نمایش پیدا نشد.</p>}
    </section>
    <nav aria-label="صفحه‌بندی عضویت‌ها" className="flex flex-wrap gap-3">
      {cursor && <Link href={href()} className={buttonClassName("secondary")}>صفحهٔ نخست</Link>}
      {result.nextCursor && <Link href={href(result.nextCursor)} className={buttonClassName("secondary")}>صفحهٔ بعد</Link>}
    </nav>
    <p className="text-xs leading-7 text-dena-muted">حداکثر ۲۰ عضویت در هر صفحه. افزودن کاربر، تغییر نقش، تعلیق، لغو و اعطای مجوز از این نما پشتیبانی نمی‌شود. نقش‌های دیگر و اطلاعات تماس نمایش داده نمی‌شوند.</p>
    </div>
  </main>;
}
