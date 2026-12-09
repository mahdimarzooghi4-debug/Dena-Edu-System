import type { Metadata } from "next";
import Link from "next/link";
import { Card } from "../../../components/ui/card";
import { getStudentProfile } from "../../../server/student/profile";
import { notFound, redirect } from "next/navigation";
import { PrivateNotesCleanup } from "../../../components/student/private-notes-cleanup";
import { StudentShell } from "../../../components/student/student-shell";
import { getServerAccessContext } from "../../../server/access/actor";
import { countStudentVideoNotes } from "../../../server/student/note-privacy";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  title: "مدیریت یادداشت‌های شخصی | دنا",
  robots: { index: false, follow: false },
};

export default async function StudentPrivateNotesPage() {
  if (!process.env.DATABASE_URL || !process.env.BETTER_AUTH_SECRET ||
      !process.env.BETTER_AUTH_URL) redirect("/login");
  const actor = await getServerAccessContext();
  if (!actor) redirect("/login");
  if (!actor.memberships.some((entry) => entry.role === "student")) notFound();
  const [count, profile] = await Promise.all([
    countStudentVideoNotes(actor.userId), getStudentProfile(actor.userId),
  ]);
  if (!profile) notFound();
  const digits = profile.phoneNumber?.replace(/\D/g, "") ?? "";
  const maskedPhone = digits.length >= 7 ? digits.slice(0, 3) + "••••" + digits.slice(-3) : null;

  return (
    <StudentShell active="account" title="حریم خصوصی و داده">
      <div className="mx-auto max-w-3xl space-y-6">
        <section className="rounded-[22px] border border-dena-border bg-white px-5 py-6 md:px-8">
          <p className="text-sm font-bold text-dena-brand">داده‌های شخصی من</p>
          <h2 className="mt-2 text-[26px] font-extrabold leading-relaxed text-dena-deep md:text-[30px]">
            مدیریت یادداشت‌های شخصی
          </h2>
          <p className="mt-2 text-sm leading-8 text-dena-muted">
            یادداشت‌هایی که خودت ذخیره کرده‌ای متعلق به حساب تو هستند.
            متن یادداشت‌های دوره‌های غیرقابل‌دسترس در این صفحه نمایش داده نمی‌شود
            و این داده‌ها وارد گزارش مؤسسه، سازمان یا خیر نمی‌شوند.
          </p>
        </section>
        <Card className="min-w-0 space-y-4 break-words rounded-[22px] p-5">
          <h2 className="text-lg font-extrabold">اطلاعات ثبت‌شده حساب</h2>
          <dl className="space-y-3 text-sm">
            <div className="flex flex-wrap justify-between gap-3"><dt>نام نمایشی</dt><dd className="font-bold">{profile.name}</dd></div>
            <div className="flex flex-wrap justify-between gap-3"><dt>شماره همراه (پوشیده)</dt><dd dir="ltr" className="font-bold">{maskedPhone ?? "ثبت نشده"}</dd></div>
            {maskedPhone && <div className="flex flex-wrap justify-between gap-3"><dt>وضعیت تأیید شماره</dt><dd>{profile.phoneNumberVerified ? "تأیید شده" : "تأیید نشده"}</dd></div>}
          </dl>
          <Link href="/student/profile" className="text-sm font-bold text-dena-brand hover:underline">مدیریت پروفایل کاربری</Link>
        </Card>
        <PrivateNotesCleanup initialCount={count} />
        <Card className="space-y-3 rounded-[22px] p-5">
          <h2 className="text-lg font-extrabold">محدوده نمایش داده‌های آموزشی</h2>
          <p className="text-sm leading-7 text-dena-muted">گزارش‌های آموزشی براساس نقش و مجوز ثبت‌شده محدود می‌شوند. متن یادداشت‌های ویدئویی وارد گزارش مؤسسه، سازمان یا خیر نمی‌شود. پاک‌کردن یادداشت‌ها معادل حذف حساب یا تمامی داده‌های آن نیست.</p>
        </Card>
      </div>
    </StudentShell>
  );
}
