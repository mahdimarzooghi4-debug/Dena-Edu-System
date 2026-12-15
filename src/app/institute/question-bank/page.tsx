import Link from "next/link";
import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { z } from "zod";
import { Card } from "../../../components/ui/card";
import { buttonClassName } from "../../../components/ui/button";
import { getServerAccessContext } from "../../../server/access/actor";
import { getInstituteQuestionBank } from "../../../server/institute/question-bank";
import { getInstituteScopes } from "../../../server/institute/scopes";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "بانک سؤال مؤسسه | دنا", robots: { index: false, follow: false } };

export default async function InstituteQuestionBankPage({
  searchParams,
}: { searchParams: Promise<{ search?: string | string[]; courseId?: string | string[]; lessonId?: string | string[]; before?: string | string[] }> }) {
  if (!process.env.DATABASE_URL || !process.env.BETTER_AUTH_SECRET ||
      !process.env.BETTER_AUTH_URL) redirect("/login");
  const actor = await getServerAccessContext();
  if (!actor) redirect("/login");
  if (!actor.memberships.some((member) => member.role === "institute")) notFound();
  const scopes = await getInstituteScopes(actor.userId);
  if (!scopes.length) notFound();
  const { search: rawSearch, courseId, lessonId, before } = await searchParams;
  if (Array.isArray(rawSearch) || Array.isArray(courseId) || Array.isArray(lessonId) || Array.isArray(before)) notFound();
  const search = rawSearch?.trim() ?? "";
  if (search.length > 120 || (courseId && !z.uuid().safeParse(courseId).success) ||
      (lessonId && !z.uuid().safeParse(lessonId).success) ||
      (before !== undefined && !z.uuid().safeParse(before).success)) notFound();
  const result = await getInstituteQuestionBank(actor.userId, search,
    { courseId: courseId || undefined, lessonId: lessonId || undefined }, { before });
  const pageHref = (cursor?: string) => {
    const query = new URLSearchParams();
    if (search) query.set("search", search);
    if (courseId) query.set("courseId", courseId);
    if (lessonId) query.set("lessonId", lessonId);
    if (cursor) query.set("before", cursor);
    return "/institute/question-bank" + (query.size ? `?${query}` : "");
  };
  const selectedCourse = result.courses.find((course) => course.id === courseId);
  const lessons = selectedCourse?.lessons ?? (courseId ? [] : result.courses.flatMap((course) =>
    course.lessons.map((lesson) => ({ id: lesson.id, title: course.title + " · " + lesson.title }))));
  const filtered = Boolean(search || courseId || lessonId);

  return (
    <main id="main-content" dir="rtl" className="min-h-screen bg-[#f8f7fc]">
      <header className="flex min-h-[72px] flex-wrap items-center justify-between gap-4 border-b border-dena-border bg-white px-5 py-4 md:px-8">
        <h1 className="text-xl font-extrabold text-dena-deep">بانک سؤال</h1>
        <Link href="/account" className="rounded-lg border border-dena-border bg-dena-bg px-4 py-2 text-sm font-bold text-dena-brand">حساب من</Link>
      </header>
      <div className="space-y-6 p-5 md:p-8">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <p className="text-sm font-bold text-dena-brand">محتوای آموزشی مؤسسه</p>
          <p className="mt-2 text-sm leading-7 text-dena-muted">
            سؤال‌های این فهرست فقط در بانک همین مؤسسه نگهداری می‌شوند.
          </p>
        </div>
        <Link href="/institute/question-bank/new" className={buttonClassName("primary")}>
          افزودن سؤال جدید
        </Link>
      </div>

      <form action="/institute/question-bank" method="get" role="search" className="flex flex-wrap items-end gap-3 rounded-xl border border-dena-border bg-white p-4">
        <div className="min-w-0 basis-full sm:basis-[220px] sm:flex-1">
          <label className="block text-sm font-bold" htmlFor="question-search">جستجو در متن سؤال</label>
          <input id="question-search" name="search" type="search" maxLength={120} defaultValue={search}
            className="mt-2 min-h-11 w-full rounded-lg border border-dena-border px-3 text-sm" />
        </div>
        <div>
          <label className="block text-sm font-bold" htmlFor="question-course">دوره آموزشی</label>
          <select id="question-course" name="courseId" defaultValue={courseId ?? ""} className="mt-2 min-h-11 w-full max-w-[250px] rounded-lg border border-dena-border bg-white px-3 text-sm">
            <option value="">همه دوره‌ها</option>
            {courseId && !selectedCourse && <option value={courseId}>دوره انتخاب‌شده</option>}
            {result.courses.map((course) => <option key={course.id} value={course.id}>{course.title}</option>)}
          </select>
        </div>
        <div>
          <label className="block text-sm font-bold" htmlFor="question-lesson">جلسه مرتبط</label>
          <select id="question-lesson" name="lessonId" defaultValue={lessonId ?? ""} className="mt-2 min-h-11 w-full max-w-[250px] rounded-lg border border-dena-border bg-white px-3 text-sm">
            <option value="">همه جلسه‌ها</option>
            {lessonId && !lessons.some((lesson) => lesson.id === lessonId) && <option value={lessonId}>جلسه انتخاب‌شده</option>}
            {lessons.map((lesson) => <option key={lesson.id} value={lesson.id}>{lesson.title}</option>)}
          </select>
        </div>
        <button type="submit" className={buttonClassName("secondary")}>اعمال فیلتر</button>
        <Link href="/institute/question-bank" className={buttonClassName("outline")}>پاک‌کردن فیلترها</Link>
      </form>
      <p className="text-xs leading-6 text-dena-muted">در هر صفحه حداکثر ۱۰۰ سؤال منطبق با فیلترها نمایش داده می‌شود. گزینه‌های دوره و جلسه از حداکثر ۵۰۰ محتوای آماده گرفته شده‌اند. برای تغییر دوره، فیلتر جلسه را روی همه جلسه‌ها بگذارید.</p>

      {result.questions.length === 0 ? (
        <Card>
          <h2 className="font-bold text-dena-deep">{filtered ? "سؤالی با این فیلترها پیدا نشد." : "سؤالی در بانک این مؤسسه نیست."}</h2>
          <p className="mt-2 text-sm leading-7 text-dena-muted">
            {filtered ? "فیلتر دوره، جلسه یا متن سؤال را تغییر دهید." : "پس از آماده‌شدن جلسه‌های دورهٔ تحت نظارت، سؤال چهارگزینه‌ای اضافه کن."}
          </p>
        </Card>
      ) : (
        <>
          <p className="text-sm text-dena-muted">
            نمایش {result.questions.length.toLocaleString("fa-IR")} سؤال در این صفحه
          </p>
          <div className="hidden overflow-x-auto rounded-xl border border-dena-border bg-white md:block">
            <table className="w-full min-w-[800px] border-collapse text-right text-sm">
              <thead className="bg-dena-bg text-dena-deep">
                <tr>
                  <th scope="col" className="p-4">متن سؤال</th>
                  <th scope="col" className="p-4">دورهٔ آموزشی</th>
                  <th scope="col" className="p-4">جلسهٔ مرتبط</th>
                  <th scope="col" className="p-4">قالب سؤال</th>
                  <th scope="col" className="p-4">تاریخ ایجاد</th>
                  <th scope="col" className="p-4">عملیات</th>
                </tr>
              </thead>
              <tbody>
                {result.questions.map((question) => (
                  <tr key={question.id} className="border-t border-dena-border align-top">
                    <td className="max-w-[360px] p-4 font-medium text-dena-brand">{question.prompt}</td>
                    <td className="p-4">{question.courseTitle}</td>
                    <td className="p-4">{question.lessonTitle}</td>
                    <td className="p-4">چهارگزینه‌ای</td>
                    <td className="whitespace-nowrap p-4">
                      {new Intl.DateTimeFormat("fa-IR", { dateStyle: "medium", timeZone: "Asia/Tehran" }).format(question.createdAt)}
                    </td>
                    <td className="p-4">
                      <Link href={`/institute/question-bank/${question.id}/edit`} className="font-bold text-dena-brand hover:underline">
                        ویرایش
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <ul className="space-y-3 md:hidden">
            {result.questions.map((question) => (
              <li key={question.id}>
                <Card className="min-w-0 space-y-2 break-words">
                  <h2 className="font-bold leading-7 text-dena-brand">{question.prompt}</h2>
                  <p className="text-sm text-dena-muted">{question.courseTitle} · {question.lessonTitle}</p>
                  <p className="text-xs text-dena-muted">
                    {new Intl.DateTimeFormat("fa-IR", { dateStyle: "medium", timeZone: "Asia/Tehran" }).format(question.createdAt)} · چهارگزینه‌ای
                  </p>
                  <Link href={`/institute/question-bank/${question.id}/edit`} className="inline-flex pt-2 text-sm font-bold text-dena-brand hover:underline">
                    ویرایش سؤال
                  </Link>
                </Card>
              </li>
            ))}
          </ul>
        </>
      )}
      {(before || result.next) && <nav aria-label="صفحه‌بندی بانک سؤال" className="flex flex-wrap gap-3">
        {before && <Link href={pageHref()} className={buttonClassName("outline")}>تازه‌ترین سؤال‌ها</Link>}
        {result.next && <Link href={pageHref(result.next)} className={buttonClassName("outline")}>سؤال‌های قدیمی‌تر</Link>}
      </nav>}
      </div>
    </main>
  );
}
