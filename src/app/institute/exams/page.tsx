import Link from "next/link";
import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { buttonClassName } from "../../../components/ui/button";
import { Card } from "../../../components/ui/card";
import { ExamStatusAction } from "../../../components/assessments/exam-status-action";
import { getServerAccessContext } from "../../../server/access/actor";
import { getInstituteExams, type InstituteExamListStatus } from "../../../server/assessments/exam-management";
const reportHref = (id: string) => "/institute/exams/" + encodeURIComponent(id);

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "آزمون‌ها | پنل مؤسسه", robots: { index: false, follow: false } };
const date = (value: Date) => new Intl.DateTimeFormat("fa-IR", {
  dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Tehran",
}).format(value);

export default async function InstituteExamsPage({ searchParams }: { searchParams: Promise<{ search?: string | string[]; status?: string | string[] }> }) {
  if (!process.env.DATABASE_URL || !process.env.BETTER_AUTH_SECRET || !process.env.BETTER_AUTH_URL) redirect("/login");
  const actor = await getServerAccessContext();
  if (!actor) redirect("/login");
  if (!actor.memberships.some((membership) => membership.role === "institute")) notFound();
  const { search: rawSearch, status: rawStatus } = await searchParams;
  if (Array.isArray(rawSearch) || Array.isArray(rawStatus)) notFound();
  const search = rawSearch?.trim() ?? "";
  const statuses: InstituteExamListStatus[] = ["all", "draft", "published", "completed", "cancelled"];
  const status = statuses.find((item) => item === (rawStatus || "all"));
  if (search.length > 80 || !status) notFound();
  const now = new Date();
  const result = await getInstituteExams(actor.userId, { search, status, asOf: now });
  return (
    <main id="main-content" dir="rtl" className="min-h-screen bg-[#f8f7fc]">
      <header className="flex min-h-[72px] flex-wrap items-center justify-between gap-4 border-b border-dena-border bg-white px-5 py-4 md:px-8">
        <h1 className="text-xl font-extrabold text-dena-deep">آزمون‌های مؤسسه</h1>
        <Link href="/account" className="rounded-lg border border-dena-border bg-dena-bg px-4 py-2 text-sm font-bold text-dena-brand">حساب من</Link>
      </header>
      <div className="space-y-6 p-5 md:p-8">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div><p className="text-sm font-bold text-dena-brand">مدیریت ارزیابی</p>
          <p className="mt-2 text-sm leading-7 text-dena-muted">برای آزمون‌های برنامه‌ریزی‌شده از بانک سؤال همین مؤسسه استفاده می‌شود.</p></div>
        <Link href="/institute/exams/new" className={buttonClassName("primary")}>ساخت آزمون</Link>
      </div>
      <section className="space-y-4" aria-labelledby="institute-exams-heading">
        <h2 id="institute-exams-heading" className="text-lg font-extrabold text-dena-deep">آزمون‌های برنامه‌ریزی‌شده</h2>
        <form action="/institute/exams" method="get" role="search" className="flex flex-wrap items-end gap-3 rounded-xl border border-dena-border bg-white p-4">
          <div className="min-w-0 basis-full sm:basis-[220px] sm:flex-1">
            <label htmlFor="exam-search" className="block text-sm font-bold">جست‌وجو در نام آزمون</label>
            <input id="exam-search" name="search" type="search" maxLength={80} defaultValue={search} className="mt-2 min-h-11 w-full rounded-lg border border-dena-border px-3" />
          </div>
          <div>
            <label htmlFor="exam-status" className="block text-sm font-bold">وضعیت آزمون</label>
            <select id="exam-status" name="status" defaultValue={status} className="mt-2 min-h-11 rounded-lg border border-dena-border bg-white px-3">
              <option value="all">همه وضعیت‌ها</option><option value="draft">پیش‌نویس</option>
              <option value="published">منتشرشده و پایان‌نیافته</option><option value="completed">پایان‌یافته</option><option value="cancelled">لغوشده</option>
            </select>
          </div>
          <button type="submit" className={buttonClassName("secondary")}>اعمال فیلتر</button>
          <Link href="/institute/exams" className={buttonClassName("outline")}>پاک‌کردن فیلترها</Link>
        </form>
        <p className="text-xs text-dena-muted">حداکثر ۲۰۰ آزمون مؤسسه منطبق با فیلترها نمایش داده می‌شود. فیلترها فقط برای آزمون‌های مؤسسه هستند.</p>
        {result.exams.length === 0 ? <Card><p className="text-sm leading-7 text-dena-muted">{search || status !== "all" ? "آزمونی با این فیلترها پیدا نشد." : "هنوز آزمونی ساخته نشده است."}</p></Card> :
          <div className="overflow-x-auto rounded-xl border border-dena-border bg-white">
            <table className="w-full min-w-[760px] border-collapse text-right text-sm">
              <thead className="bg-dena-bg"><tr>{["نام آزمون", "دوره", "سؤال", "مدت", "وضعیت", "زمان شروع", "عملیات"].map((label) => <th className="p-4" key={label}>{label}</th>)}</tr></thead>
              <tbody>{result.exams.map((exam) => <tr key={exam.id} className="border-t border-dena-border">
                <th scope="row" className="p-4 font-bold"><Link href={reportHref(exam.id)} className="text-dena-brand hover:underline">{exam.title}</Link></th><td className="p-4">{exam.courseTitle}</td>
                <td className="p-4">{exam.questionCount.toLocaleString("fa-IR")}</td><td className="p-4">{exam.durationMinutes.toLocaleString("fa-IR")} دقیقه</td>
                <td className="p-4">{exam.status === "draft" ? "پیش‌نویس" : exam.status === "published" ? (exam.endsAt <= now ? "پایان‌یافته" : exam.startsAt > now ? "منتشرشده؛ هنوز آغاز نشده" : "در بازه برگزاری") : "لغوشده"}</td><td className="p-4">{date(exam.startsAt)}</td>
                <td className="p-4"><ExamStatusAction id={exam.id} role="institute" status={exam.status} /></td>
              </tr>)}</tbody>
            </table>
          </div>}
      </section>
      <section className="space-y-4" aria-labelledby="dena-exams-heading">
        <div><h2 id="dena-exams-heading" className="text-lg font-extrabold text-dena-deep">آزمون‌های هماهنگ دنا</h2>
          <p className="mt-1 text-sm text-dena-muted">این آزمون‌ها را دنا مدیریت می‌کند؛ مؤسسه امکان ساخت یا ویرایش آن‌ها را ندارد.</p></div>
        {result.denaExams.length === 0 ? <Card><p className="text-sm text-dena-muted">آزمون هماهنگ منتشرشده‌ای در دسترس نیست.</p></Card> :
          <ul className="grid gap-3 md:grid-cols-2">{result.denaExams.map((exam) => <li key={exam.id}><Card className="space-y-2">
            <h3 className="font-bold text-dena-deep">{exam.title}</h3><p className="text-sm text-dena-muted">{date(exam.startsAt)} · {exam.durationMinutes} دقیقه · {exam.questionCount} سؤال</p>
            <p className="text-xs text-dena-muted">نمایش فقط؛ مدیریت آزمون بر عهدهٔ دناست.</p>
            <Link href={`/institute/exams/national/${exam.id}`} className="block text-sm font-bold text-dena-brand hover:underline">مشاهده جزئیات آزمون هماهنگ</Link>
          </Card></li>)}</ul>}
      </section>
      </div>
    </main>
  );
}
