import Link from "next/link";
import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { z } from "zod";
import { buttonClassName } from "@/components/ui/button";
import { getServerAccessContext } from "@/server/access/actor";
import { getInstituteCourseDetail } from "@/server/institute/course-detail";
import { getInstituteStudents } from "@/server/institute/students";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  title: "دانش‌آموزان | دنا", robots: { index: false, follow: false },
};

export default async function InstituteStudentsPage({ searchParams }: {
  searchParams: Promise<{ query?: string | string[]; courseId?: string | string[]; status?: string | string[]; cursor?: string | string[] }>;
}) {
  if (!process.env.DATABASE_URL || !process.env.BETTER_AUTH_SECRET || !process.env.BETTER_AUTH_URL) redirect("/login");
  const actor = await getServerAccessContext();
  if (!actor) redirect("/login");
  const instituteIds = [...new Set(actor.memberships.flatMap((item) =>
    item.role === "institute" ? [item.instituteId] : []))];
  if (!instituteIds.length) notFound();
  const { query: rawQuery, courseId, status: rawStatus, cursor } = await searchParams;
  if (Array.isArray(rawQuery) || Array.isArray(courseId) || Array.isArray(rawStatus) || Array.isArray(cursor)) notFound();
  const query = rawQuery?.trim() ?? "";
  if (query.length > 200 || (courseId && !z.uuid().safeParse(courseId).success) ||
      (cursor && !z.uuid().safeParse(cursor).success)) notFound();
  const status = rawStatus === "active" || rawStatus === "cancelled" ? rawStatus : undefined;
  if (rawStatus && !status) notFound();
  const course = courseId ? await getInstituteCourseDetail(actor.userId, instituteIds, courseId) : null;
  if (courseId && (!course || course.supervisionStatus !== "approved")) notFound();
  const result = await getInstituteStudents(actor.userId, instituteIds, { query, courseId, status, cursor });
  const href = (nextCursor?: string) => {
    const params = new URLSearchParams();
    if (query) params.set("query", query);
    if (courseId) params.set("courseId", courseId);
    if (status) params.set("status", status);
    if (nextCursor) params.set("cursor", nextCursor);
    return "/institute/students" + (params.size ? "?" + params.toString() : "");
  };
  return <main id="main-content" dir="rtl" className="min-h-screen bg-[#f8f7fc]">
    <header className="flex min-h-[72px] flex-wrap items-center justify-between gap-4 border-b border-[#e5e1ed] bg-white px-5 py-4 md:px-8">
      <h1 className="text-xl font-extrabold text-dena-deep">دانش‌آموزان</h1>
      <Link href="/account" className="rounded-lg border border-dena-border bg-dena-bg px-4 py-2 text-sm font-bold text-dena-brand">حساب من</Link>
    </header>
    <div className="space-y-6 p-5 md:p-8">
    <div className="space-y-3">
      <Link href="/institute" className="text-sm font-bold text-dena-brand hover:underline">بازگشت به داشبورد</Link>
      <p className="mt-2 text-sm leading-7 text-dena-muted">ثبت‌نام‌های دوره‌های دارای نظارت تأییدشدهٔ مؤسسه؛ هر ردیف یک ثبت‌نام است، نه یک دانش‌آموز یکتا.</p>
      {course && <p className="mt-2 font-bold">دوره: {course.title}</p>}
    </div>
    <form action="/institute/students" method="get" role="search" className="flex flex-wrap items-end gap-3 rounded-xl border border-dena-border bg-white p-4">
      {courseId && <input type="hidden" name="courseId" value={courseId} />}
      <div className="min-w-0 basis-full sm:basis-[220px] sm:flex-1">
        <label htmlFor="student-query" className="block text-sm font-bold">جست‌وجو نام دانش‌آموز</label>
        <input id="student-query" name="query" type="search" maxLength={200} defaultValue={query} className="mt-2 min-h-11 w-full rounded-lg border border-dena-border px-3" />
      </div>
      <div>
        <label htmlFor="student-status" className="block text-sm font-bold">وضعیت ثبت‌نام</label>
        <select id="student-status" name="status" defaultValue={status ?? ""} className="mt-2 min-h-11 rounded-lg border border-dena-border bg-white px-3">
          <option value="">همه وضعیت‌ها</option><option value="active">فعال</option><option value="cancelled">لغوشده</option>
        </select>
      </div>
      <button type="submit" className={buttonClassName()}>اعمال فیلتر</button>
      <Link href="/institute/students" className={buttonClassName("secondary")}>همه دوره‌ها و پاک‌کردن فیلترها</Link>
    </form>
    <section aria-labelledby="student-directory" className="overflow-hidden rounded-xl border border-dena-border bg-white">
      <h2 id="student-directory" className="border-b border-dena-border bg-dena-bg p-4 font-extrabold">فهرست دانش‌آموزان</h2>
      {result.rows.length ? <div className="overflow-x-auto">
        <table className="w-full min-w-[560px] text-right text-sm">
          <thead className="bg-dena-bg"><tr><th scope="col" className="p-4">نام دانش‌آموز</th><th scope="col" className="p-4">دوره</th><th scope="col" className="p-4">وضعیت ثبت‌نام</th><th scope="col" className="p-4">پرونده</th></tr></thead>
          <tbody>{result.rows.map((row) => <tr key={row.enrollmentId} className="border-t border-dena-border">
            <th scope="row" className="p-4">{row.name}</th>
            <td className="p-4"><Link className="font-bold text-dena-brand hover:underline" href={"/institute/courses/" + row.courseId}>{row.courseTitle}</Link></td>
            <td className="p-4">{row.status === "active" ? "ثبت‌نام فعال" : "ثبت‌نام لغوشده"}</td>
            <td className="p-4"><Link className="font-bold text-dena-brand hover:underline" href={"/institute/students/enrollments/" + row.enrollmentId}>مشاهده پرونده</Link></td>
          </tr>)}</tbody>
        </table>
      </div> : <p className="p-6 text-sm text-dena-muted">دانش‌آموزی برای نمایش پیدا نشد</p>}
    </section>
    <nav aria-label="صفحه‌بندی فهرست دانش‌آموزان" className="flex flex-wrap gap-3">
      {cursor && <Link href={href()} className={buttonClassName("secondary")}>صفحهٔ نخست</Link>}
      {result.nextCursor && <Link href={href(result.nextCursor)} className={buttonClassName("secondary")}>صفحهٔ بعد</Link>}
    </nav>
    <p className="text-xs leading-7 text-dena-muted">حداکثر ۲۰ ثبت‌نام در هر صفحه. این فهرست شامل اطلاعات تماس، نمره، پاسخ‌ها، یادداشت خصوصی و زمان آخرین فعالیت نیست.</p>
    </div>
  </main>;
}
