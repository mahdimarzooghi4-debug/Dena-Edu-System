import Link from "next/link";
import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { z } from "zod";
import { getServerAccessContext } from "@/server/access/actor";
import { getInstituteEnrollmentProfile } from "@/server/institute/students";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  title: "پرونده ثبت‌نام دانش‌آموز | دنا", robots: { index: false, follow: false },
};
const roles = { teacher: "مدرس", academic_supporter: "پشتیبان تحصیلی", counselor: "مشاور" } as const;
const fa = (value: number) => value.toLocaleString("fa-IR");
const date = (value: Date) => new Intl.DateTimeFormat("fa-IR", {
  dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Tehran",
}).format(value);

export default async function InstituteEnrollmentProfilePage({ params }: {
  params: Promise<{ enrollmentId: string }>;
}) {
  if (!process.env.DATABASE_URL || !process.env.BETTER_AUTH_SECRET || !process.env.BETTER_AUTH_URL) redirect("/login");
  const actor = await getServerAccessContext();
  if (!actor) redirect("/login");
  const instituteIds = [...new Set(actor.memberships.flatMap((item) =>
    item.role === "institute" ? [item.instituteId] : []))];
  const { enrollmentId } = await params;
  if (!instituteIds.length || !z.uuid().safeParse(enrollmentId).success) notFound();
  const profile = await getInstituteEnrollmentProfile(actor.userId, instituteIds, enrollmentId);
  if (!profile) notFound();
  const growth = profile.growth;
  const percent = growth && growth.ready > 0 ? Math.round(growth.marked / growth.ready * 100) : null;
  return <main id="main-content" dir="rtl" className="min-h-screen bg-[#f8f7fc]">
    <header className="flex min-h-[72px] flex-wrap items-center justify-between gap-3 border-b border-dena-border bg-white px-5 py-4 md:px-8">
      <h1 className="min-w-0 break-words text-xl font-extrabold text-dena-deep">{profile.name}</h1>
      <Link href={"/institute/students?courseId=" + encodeURIComponent(profile.courseId)} className="text-sm font-bold text-dena-brand hover:underline">بازگشت به دانش‌آموزان دوره</Link>
    </header>
    <div className="space-y-6 p-5 md:p-8">
    <section aria-label="پرونده ثبت‌نام دانش‌آموز" className="space-y-3 rounded-xl border border-dena-border bg-white p-5">
      <p className="text-sm font-bold text-dena-brand">پرونده ثبت‌نام دانش‌آموز</p>
      <p>دوره: <Link href={"/institute/courses/" + profile.courseId} className="font-bold text-dena-brand hover:underline">{profile.courseTitle}</Link></p>
      <p className="text-sm text-dena-muted">تاریخ ثبت‌نام: {date(profile.enrolledAt)}</p>
      <p className="text-sm font-bold">{profile.status === "active" ? "ثبت‌نام فعال" : "ثبت‌نام لغوشده"}</p>
    </section>
    {growth ? <>
      <section aria-labelledby="enrollment-growth" className="space-y-3 rounded-xl border border-dena-border bg-white p-5">
        <h2 id="enrollment-growth" className="text-lg font-extrabold">پیشرفت ثبت‌شده در دوره</h2>
        <Link href={`/institute/learning?enrollmentId=${encodeURIComponent(enrollmentId)}#student-learning`} className="text-sm font-bold text-dena-brand hover:underline">مشاهده مسیر رشد ثبت‌شده</Link>
        <p>{fa(growth.marked)} از {fa(growth.ready)} جلسه آماده به انتخاب دانش‌آموز علامت تکمیل دارد.</p>
        {percent !== null && <div className="h-3 overflow-hidden rounded-full bg-dena-bg" role="progressbar"
          aria-label="نسبت جلسات علامت‌خورده به جلسات آماده"
          aria-valuemin={0} aria-valuemax={100} aria-valuenow={percent}>
          <div className="h-full rounded-full bg-dena-brand" style={{ width: percent + "%" }} />
        </div>}
        <p className="text-xs leading-7 text-dena-muted">علامت اختیاری تکمیل، اثبات مشاهده، یادگیری یا نمره نیست. درصد تاریخی رشد محاسبه نمی‌شود.</p>
      </section>
      <section aria-labelledby="enrollment-activities" className="space-y-3 rounded-xl border border-dena-border bg-white p-5">
        <h2 id="enrollment-activities" className="text-lg font-extrabold">فعالیت‌های ثبت‌شده</h2>
        <p className="text-xs text-dena-muted">حداکثر ۱۰ مورد اخیر از علامت‌های فعلی جلسات آماده و ارزیابی‌های تأییدشدهٔ ارسال‌شده.</p>
        {growth.activities.length ? <ol className="divide-y divide-dena-border">
          {growth.activities.map((activity) => <li key={activity.kind + activity.id} className="flex flex-wrap justify-between gap-3 py-3">
            <span>{activity.kind === "video" ? "ثبت علامت تکمیل جلسه" : "ارسال ارزیابی یادگیری"}: {activity.title}</span>
            <time dateTime={activity.occurredAt.toISOString()} className="text-xs text-dena-muted">{date(activity.occurredAt)}</time>
          </li>)}
        </ol> : <p className="text-sm text-dena-muted">فعالیتی در این محدوده ثبت نشده است.</p>}
      </section>
      <section aria-labelledby="enrollment-team" className="space-y-3 rounded-xl border border-dena-border bg-white p-5">
        <h2 id="enrollment-team" className="text-lg font-extrabold">تیم آموزشی همین دوره</h2>
        {growth.team.length ? <ul className="space-y-2">{growth.team.map((member) => <li key={member.id}>{member.name} — {roles[member.role]}</li>)}</ul>
          : <p className="text-sm text-dena-muted">عضو فعالی برای تیم ثبت نشده است.</p>}
        {growth.hasMoreTeam && <p className="text-xs text-dena-muted">فقط ۵۰ عضو نخست نمایش داده می‌شوند.</p>}
      </section>
    </> : <p className="rounded-xl border border-dena-border bg-white p-5 text-sm">پس از لغو ثبت‌نام، گزارش رشد نمایش داده نمی‌شود.</p>}
    <p className="text-xs leading-7 text-dena-muted">این پرونده فقط به همین ثبت‌نام و دوره محدود است؛ اطلاعات تماس، یادداشت خصوصی، پاسخ‌ها و نمرات نمایش داده نمی‌شوند.</p>
  </div>
    </main>;
}
