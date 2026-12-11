import Link from "next/link";
import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { Card } from "@/components/ui/card";
import { buttonClassName } from "@/components/ui/button";
import { StudentShell } from "@/components/student/student-shell";
import { getServerAccessContext } from "@/server/access/actor";
import { getStudentProfile } from "@/server/student/profile";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  title: "پروفایل کاربری | دنا",
  robots: { index: false, follow: false },
};

function phoneLabel(value: string | null) {
  if (!value) return "ثبت نشده";
  return value;
}

export default async function StudentProfilePage() {
  if (!process.env.DATABASE_URL || !process.env.BETTER_AUTH_SECRET ||
      !process.env.BETTER_AUTH_URL) redirect("/login");

  const actor = await getServerAccessContext();
  if (!actor) redirect("/login");
  if (!actor.memberships.some((entry) => entry.role === "student")) notFound();

  const profile = await getStudentProfile(actor.userId);
  if (!profile) notFound();

  return (
    <StudentShell active="account" title="پروفایل کاربری">
      <div className="space-y-6">
        <Card className="min-w-0 break-words rounded-[22px] p-5 md:p-8">
          <div className="flex flex-wrap items-center gap-4">
            <span aria-hidden="true" className="grid size-14 shrink-0 place-items-center rounded-2xl bg-dena-lavender text-xl font-extrabold text-dena-brand">{Array.from(profile.name.trim())[0] ?? "د"}</span>
            <div className="min-w-0"><p className="text-sm font-bold text-dena-brand">اطلاعات حساب</p>
              <h2 className="mt-2 break-words text-2xl font-extrabold">{profile.name}</h2></div>
          </div>

          <dl className="mt-6 grid gap-3 md:grid-cols-2">
            <div className="rounded-2xl bg-dena-bg p-5">
              <dt className="text-xs text-dena-muted">نام نمایشی</dt>
              <dd className="mt-2 font-bold">{profile.name}</dd>
            </div>
            <div className="rounded-2xl bg-dena-bg p-5">
              <dt className="text-xs text-dena-muted">شماره همراه</dt>
              <dd className="mt-2 font-bold" dir="ltr">
                {phoneLabel(profile.phoneNumber)}
              </dd>
              {profile.phoneNumber && (
                <p className="mt-2 text-xs text-dena-muted">
                  {profile.phoneNumberVerified ? "تأیید شده" : "هنوز تأیید نشده"}
                </p>
              )}
            </div>
          </dl>

          {profile.phoneNumber && profile.phoneNumberVerified ? <div className="mt-6">
            <Link href="/student/profile/phone-change" className={buttonClassName("secondary")}>تغییر شماره همراه</Link>
          </div> : <p className="mt-5 text-xs leading-7 text-dena-muted">
            برای تغییر شماره، ابتدا باید شمارهٔ فعلی حساب تأیید شده باشد.
          </p>}
        </Card>

        <section className="grid gap-4 md:grid-cols-2" aria-label="تنظیمات حساب">
          <Card className="min-w-0 rounded-[22px] p-5 md:p-6">
            <h2 className="text-lg font-extrabold">حریم خصوصی و داده</h2>
            <p className="mt-2 text-sm leading-7 text-dena-muted">
              یادداشت‌های شخصی ویدئو فقط برای خودت هستند و در گزارش مؤسسه،
              سازمان یا خیر نمایش داده نمی‌شوند.
            </p>
            <Link
              href="/student/privacy"
              className={buttonClassName("secondary", "mt-5")}
            >
              مدیریت داده‌های شخصی
            </Link>
          </Card>

          <Card className="min-w-0 rounded-[22px] p-5 md:p-6">
            <h2 className="text-lg font-extrabold">حساب دنا</h2>
            <p className="mt-2 text-sm leading-7 text-dena-muted">
              مدیریت نقش‌های سازمانی، نشست و خروج از حساب در فضای اصلی حساب انجام می‌شود.
            </p>
            <Link
              href="/account"
              className={buttonClassName("outline", "mt-5")}
            >
              رفتن به حساب من
            </Link>
          </Card>
          <Card className="rounded-[22px] p-5 md:p-6">
            <h2 className="text-lg font-extrabold">اعلان‌ها و پشتیبانی</h2>
            <p className="mt-2 text-sm leading-7 text-dena-muted">پیگیری اعلان‌های پشتیبانی و درخواست‌های فنی همین حساب.</p>
            <div className="mt-4 flex flex-wrap gap-3">
              <Link href="/student/notifications" className={buttonClassName("secondary")}>مشاهده اعلان‌ها</Link>
              <Link href="/support" className={buttonClassName("outline")}>پشتیبانی فنی</Link>
            </div>
          </Card>
        </section>
      </div>
    </StudentShell>
  );
}
