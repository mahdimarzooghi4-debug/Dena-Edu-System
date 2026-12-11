import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { z } from "zod";
import { buttonClassName } from "@/components/ui/button";
import { getServerAccessContext } from "@/server/access/actor";
import { getInstituteTeamDirectory, type DirectoryRole } from "@/server/institute/team-directory";

export type TeamDirectorySearchParams = Promise<{
  query?: string | string[]; status?: string | string[]; cursor?: string | string[];
}>;

export async function InstituteTeamDirectoryPage({ role, searchParams }: {
  role: DirectoryRole; searchParams: TeamDirectorySearchParams;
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
  const status = rawStatus === "active" || rawStatus === "inactive" ? rawStatus : undefined;
  if (rawStatus && !status) notFound();
  const result = await getInstituteTeamDirectory(actor.userId, instituteIds, role, { query, status, cursor });
  const isTeacher = role === "teacher";
  const title = isTeacher ? "مدرس‌ها" : "پشتیبانان تحصیلی";
  const route = isTeacher ? "/institute/instructors" : "/institute/academic-supporters";
  const href = (nextCursor?: string) => {
    const params = new URLSearchParams();
    if (query) params.set("query", query);
    if (status) params.set("status", status);
    if (nextCursor) params.set("cursor", nextCursor);
    return route + (params.size ? "?" + params.toString() : "");
  };
  return <main id="main-content" dir="rtl" className="min-h-screen bg-[#f8f7fc]">
    <header className="flex min-h-[72px] flex-wrap items-center justify-between gap-4 border-b border-dena-border bg-white px-5 py-4 md:px-8">
      <h1 className="text-xl font-extrabold text-dena-deep">{title}</h1>
      <Link href="/account" className="rounded-lg border border-dena-border bg-dena-bg px-4 py-2 text-sm font-bold text-dena-brand">حساب من</Link>
    </header>
    <div className="space-y-6 p-5 md:p-8">
    <div className="space-y-3">
      <Link href="/institute" className="text-sm font-bold text-dena-brand hover:underline">بازگشت به داشبورد</Link>
      <p className="text-sm leading-7 text-dena-muted">فقط انتساب‌های واقعی به دوره‌های دارای نظارت تأییدشدهٔ مؤسسه نمایش داده می‌شوند. هر ردیف یک انتساب دوره‌ای است.</p>
      <Link href="/institute/courses" className={buttonClassName("secondary")}>مشاهده دوره‌ها</Link>
    </div>
    <form action={route} method="get" role="search" className="flex flex-wrap items-end gap-3 rounded-xl border border-dena-border bg-white p-4">
      <div className="min-w-0 basis-full sm:basis-[220px] sm:flex-1">
        <label htmlFor="team-directory-query" className="block text-sm font-bold">جست‌وجوی نام یا دوره</label>
        <input id="team-directory-query" name="query" type="search" maxLength={200} defaultValue={query}
          className="mt-2 min-h-11 w-full rounded-lg border border-dena-border px-3" />
      </div>
      <div>
        <label htmlFor="team-directory-status" className="block text-sm font-bold">وضعیت انتساب</label>
        <select id="team-directory-status" name="status" defaultValue={status ?? ""}
          className="mt-2 min-h-11 rounded-lg border border-dena-border bg-white px-3">
          <option value="">همه وضعیت‌ها</option><option value="active">فعال</option><option value="inactive">پایان‌یافته</option>
        </select>
      </div>
      <button type="submit" className={buttonClassName()}>اعمال فیلتر</button>
      <Link href={route} className={buttonClassName("secondary")}>پاک‌کردن فیلترها</Link>
    </form>
    <section aria-labelledby="team-directory-heading" className="overflow-hidden rounded-xl border border-dena-border bg-white">
      <h2 id="team-directory-heading" className="border-b border-dena-border bg-dena-bg p-4 font-extrabold">فهرست انتساب‌ها</h2>
      {result.rows.length ? <>
      <div className="hidden overflow-x-auto md:block">
        <table className="w-full min-w-[700px] text-right text-sm">
          <thead className="bg-dena-bg"><tr>
            <th scope="col" className="p-4">نام</th><th scope="col" className="p-4">دوره</th>
            <th scope="col" className="p-4">وضعیت انتساب</th><th scope="col" className="p-4">ثبت‌نام فعال دوره</th>
            <th scope="col" className="p-4">عملیات</th>
          </tr></thead>
          <tbody>{result.rows.map((row) => <tr key={row.assignmentId} className="border-t border-dena-border">
            <th scope="row" className="p-4">{row.name}</th>
            <td className="p-4">{row.courseTitle}</td>
            <td className="p-4">{row.status === "active" ? "انتساب فعال" : "انتساب پایان‌یافته"}</td>
            <td className="p-4">{row.activeEnrollments.toLocaleString("fa-IR")}</td>
            <td className="space-y-2 p-4">
              {isTeacher && <Link className="block font-bold text-dena-brand hover:underline" href={`/institute/instructors/${row.assignmentId}`}>جزئیات انتساب مدرس</Link>}
              <Link className="block font-bold text-dena-brand hover:underline" href={`/institute/courses/${row.courseId}#institute-course-team`}>تیم آموزشی دوره</Link>
            </td>
          </tr>)}</tbody>
        </table>
      </div>
      <ul className="divide-y divide-dena-border md:hidden">
        {result.rows.map((row) => <li key={row.assignmentId} className="min-w-0 space-y-3 break-words p-4">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <h3 className="font-bold text-dena-deep">{row.name}</h3>
            <span className="rounded-md bg-dena-bg px-2 py-1 text-xs font-bold">{row.status === "active" ? "انتساب فعال" : "انتساب پایان‌یافته"}</span>
          </div>
          <p className="text-sm text-dena-muted">{row.courseTitle}</p>
          <p className="text-xs text-dena-muted">ثبت‌نام فعال دوره: {row.activeEnrollments.toLocaleString("fa-IR")}</p>
          <div className="flex flex-wrap gap-3 text-sm font-bold text-dena-brand">
            {isTeacher && <Link href={`/institute/instructors/${row.assignmentId}`}>جزئیات انتساب مدرس</Link>}
            <Link href={`/institute/courses/${row.courseId}#institute-course-team`}>تیم آموزشی دوره</Link>
          </div>
        </li>)}
      </ul>
      </> : <p className="p-6 text-sm text-dena-muted">انتسابی برای نمایش پیدا نشد.</p>}
    </section>
    <nav aria-label="صفحه‌بندی انتساب‌ها" className="flex flex-wrap gap-3">
      {cursor && <Link href={href()} className={buttonClassName("secondary")}>صفحهٔ نخست</Link>}
      {result.nextCursor && <Link href={href(result.nextCursor)} className={buttonClassName("secondary")}>صفحهٔ بعد</Link>}
    </nav>
    <p className="text-xs leading-7 text-dena-muted">حداکثر ۲۰ انتساب در هر صفحه. شمار ثبت‌نام‌ها مربوط به دوره است، نه تعداد افراد تحت مسئولیت شخص. {isTeacher ? "تعداد جلسات تدریس منتسب به مدرس از داده‌های فعلی قابل استنتاج نیست." : "حوزه تخصصی و تعداد دانش‌آموزان اختصاصی پشتیبان از داده‌های فعلی قابل استنتاج نیست."} اطلاعات تماس و دسترسی‌های خصوصی نمایش داده نمی‌شوند.</p>
    </div>
  </main>;
}
