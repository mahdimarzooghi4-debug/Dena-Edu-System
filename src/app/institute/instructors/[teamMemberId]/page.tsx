import Link from "next/link";
import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { z } from "zod";
import { Card } from "@/components/ui/card";
import { buttonClassName } from "@/components/ui/button";
import { getServerAccessContext } from "@/server/access/actor";
import { getInstituteInstructorAssignment } from "@/server/institute/team-directory";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "جزئیات انتساب مدرس | دنا", robots: { index: false, follow: false } };
const date = (value: Date) => new Intl.DateTimeFormat("fa-IR", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Tehran" }).format(value);

export default async function InstituteInstructorDetailPage({ params }: { params: Promise<{ teamMemberId: string }> }) {
  if (!process.env.DATABASE_URL || !process.env.BETTER_AUTH_SECRET || !process.env.BETTER_AUTH_URL) redirect("/login");
  const actor = await getServerAccessContext();
  if (!actor) redirect("/login");
  const instituteIds = [...new Set(actor.memberships.flatMap((item) =>
    item.role === "institute" ? [item.instituteId] : []))];
  if (!instituteIds.length) notFound();
  const { teamMemberId } = await params;
  if (!z.uuid().safeParse(teamMemberId).success) notFound();
  const assignment = await getInstituteInstructorAssignment(actor.userId, instituteIds, teamMemberId);
  if (!assignment) notFound();
  return <main id="main-content" dir="rtl" className="min-h-screen bg-[#f8f7fc]">
    <header className="flex min-h-[72px] flex-wrap items-center justify-between gap-3 border-b border-dena-border bg-white px-5 py-4 md:px-8">
      <h1 className="min-w-0 break-words text-xl font-extrabold text-dena-deep">جزئیات انتساب مدرس</h1>
      <Link href="/institute/instructors" className="text-sm font-bold text-dena-brand hover:underline">بازگشت به مدرس‌ها</Link>
    </header>
    <div className="space-y-6 p-5 md:p-8">
      <p className="text-sm leading-7 text-dena-muted">اطلاعات یک انتساب واقعی در دوره تحت نظارت تأییدشده مؤسسه.</p>
    <Card className="space-y-5">
      <div>
        <p className="text-xs font-bold text-dena-brand">مدرس دوره</p>
        <h2 className="mt-2 text-xl font-extrabold">{assignment.name}</h2>
      </div>
      <dl className="grid gap-4 rounded-xl bg-dena-bg p-4 text-sm sm:grid-cols-2">
        <div><dt className="text-dena-muted">عنوان دوره</dt><dd className="mt-1 font-bold">{assignment.courseTitle}</dd></div>
        <div><dt className="text-dena-muted">وضعیت انتساب</dt><dd className="mt-1 font-bold">{assignment.status === "active" ? "انتساب فعال" : "انتساب پایان‌یافته"}</dd></div>
        <div><dt className="text-dena-muted">تاریخ انتساب</dt><dd className="mt-1">{date(assignment.assignedAt)}</dd></div>
        {assignment.endedAt && <div><dt className="text-dena-muted">زمان پایان انتساب</dt><dd className="mt-1">{date(assignment.endedAt)}</dd></div>}
        <div><dt className="text-dena-muted">ثبت‌نام فعال دوره</dt><dd className="mt-1 font-bold">{assignment.activeEnrollments.toLocaleString("fa-IR")}</dd></div>
      </dl>
      <div className="flex flex-wrap gap-3">
        <Link href={`/institute/courses/${assignment.courseId}#institute-course-team`} className={buttonClassName("secondary")}>تیم آموزشی دوره</Link>
        <Link href={`/institute/sessions?courseId=${encodeURIComponent(assignment.courseId)}`} className={buttonClassName("secondary")}>محتوای ثبت‌شده دوره</Link>
      </div>
      <p className="text-xs leading-7 text-dena-muted">شمار ثبت‌نام متعلق به دوره است، نه تعداد دانش‌آموزان اختصاصی مدرس. محتوای دوره به این مدرس منتسب نشده است و تعداد جلسات تدریس او قابل استنتاج نیست. اطلاعات تماس خصوصی نمایش داده نمی‌شود.</p>
    </Card>
  </div>
  </main>;
}
