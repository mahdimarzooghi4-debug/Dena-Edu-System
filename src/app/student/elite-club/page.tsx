import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { Card } from "@/components/ui/card";
import { StudentShell } from "@/components/student/student-shell";
import { EliteIntakeAction } from "@/components/student/elite-intake-action";
import { eliteIntakeEnabled, getOwnEliteIntake } from "@/server/elite/intake";
import { getServerAccessContext } from "@/server/access/actor";
import { eliteServicesEnabled } from "@/server/elite/services";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  title: "باشگاه نخبگان | دنا",
  robots: { index: false, follow: false },
};

export default async function StudentEliteClubPage() {
  if (!process.env.DATABASE_URL || !process.env.BETTER_AUTH_SECRET ||
      !process.env.BETTER_AUTH_URL) redirect("/login");

  const actor = await getServerAccessContext();
  if (!actor) redirect("/login");
  if (!actor.memberships.some((entry) => entry.role === "student")) notFound();

  const intakeEnabled = eliteIntakeEnabled();
  const application = intakeEnabled ? await getOwnEliteIntake(actor.userId) : null;
  const servicesEnabled = eliteServicesEnabled();
  const intakeStatus = application ? ({ submitted: "در انتظار بررسی", reviewed: "بررسی ثبت شد",
    approved: "عضویت تأیید شد", rejected: "درخواست عضویت رد شد" } as const)[application.status] : "بدون درخواست";

  return (
    <StudentShell active="elite" title="باشگاه نخبگان">
      <div className="space-y-4 md:space-y-8">
        <section aria-labelledby="elite-page-heading" className="space-y-1 text-right md:space-y-2">
          <h2 id="elite-page-heading" className="font-sans text-xl font-bold text-dena-ink md:text-[32px]">باشگاه نخبگان</h2>
          <p className="text-[13px] leading-5 text-dena-muted md:text-base md:leading-7">فضایی ویژه برای فرصت‌ها و مسیرهای رشد بیشتر در دنا.</p>
        </section>

        <div className="grid items-start gap-4 md:gap-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,420px)] lg:gap-x-6">
          <Card aria-labelledby="elite-membership-heading" className="space-y-3 rounded-[16px] p-4 md:space-y-5 md:rounded-[20px] md:p-6 lg:col-start-1 lg:row-start-1">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 id="elite-membership-heading" className="font-sans text-[15px] font-bold md:text-lg">وضعیت من در باشگاه</h2>
              <span className="rounded-full bg-dena-bg px-3 py-1 text-[11px] font-bold text-dena-muted md:px-4 md:py-2 md:text-[13px]">{!intakeEnabled ? "وضعیت نامشخص" : intakeStatus}</span>
            </div>
            <div className="space-y-1 text-[13px] leading-5 text-dena-muted md:text-sm md:leading-[22px]">
              {intakeEnabled ? <>
                <p>{application?.status === "approved" ? "عضویت باشگاه تأیید شده است؛ این تأیید به معنی دریافت حمایت نیست." : "ثبت یا بررسی درخواست به معنی عضویت، قبولی یا دریافت حمایت نیست."}</p>
                {application?.status === "approved" && <Link href="/student/elite-club/member" className="inline-flex min-h-11 items-center font-bold text-dena-brand">مشاهدهٔ عضویت من</Link>}
                {application ? <p>شمارهٔ پیگیری: <bdi>{application.id}</bdi></p>
                  : <EliteIntakeAction endpoint="/api/student/elite-intake" label="ثبت درخواست بررسی عضویت" />}
              </> : <>
                <p>دسترسی عملیاتی باشگاه هنوز فعال نشده است</p>
                <p>وضعیت عضویت فقط پس از اتصال به سامانه رسمی باشگاه قابل نمایش است.</p>
              </>}
            </div>
          </Card>
          <section aria-labelledby="elite-support-heading" className="space-y-3 md:space-y-6 lg:col-span-2 lg:row-start-2">
            <h2 id="elite-support-heading" className="font-sans text-lg font-bold">حمایت‌های باشگاه</h2>
            <div className="grid gap-3 md:grid-cols-2 md:gap-5">
              {[
                ["educational-support", "حمایت آموزشی", "آموزش‌ها و فرصت‌های غیردرسی برای رشد و توسعه اعضای باشگاه."],
                ["teaching-support", "حمایت تدریس", "فرصت‌های فعالیت اعضای باشگاه به‌عنوان پشتیبان تحصیلی در آموزشگاه‌ها."],
                ["welfare-support", "حمایت رفاهی", "حمایت‌ها و خدمات رفاهی تعریف‌شده برای اعضای باشگاه."],
                ["business-support", "حمایت کسب‌وکار", "فرصت‌ها و حمایت‌های مرتبط با مسیرهای کسب‌وکار اعضای باشگاه."],
              ].map(([slug, title, description]) => (
                <Card key={slug} className="flex min-w-0 flex-col gap-3 rounded-xl p-4 md:rounded-2xl md:p-6">
                  <h3 className="flex min-h-10 items-center font-sans text-base font-bold md:text-lg">{title}</h3>
                  <p className="flex-1 text-[13px] leading-5 text-dena-muted md:text-sm md:leading-[22px]">{description}</p>
                  <p className="self-end text-xs font-semibold text-dena-muted md:text-[13px]">{servicesEnabled ? (application?.status === "approved" ? "فرصت‌ها و درخواست‌های من" : "ویژهٔ اعضای تأییدشده") : "هنوز فعال نشده"}</p>
                  <Link href={"/student/elite-club/" + slug} className="inline-flex min-h-11 items-center self-start text-[13px] font-semibold text-dena-brand hover:underline md:text-sm">{servicesEnabled && application?.status === "approved" ? "مشاهدهٔ " : "آشنایی با "}{title}</Link>
                </Card>
              ))}
            </div>
          </section>
          <Card aria-labelledby="elite-about-heading" className="space-y-3 rounded-[16px] p-4 md:space-y-4 md:rounded-[20px] md:p-6 lg:col-start-2 lg:row-start-1">
            <h2 id="elite-about-heading" className="font-sans text-lg font-bold">باشگاه نخبگان چه فضایی است؟</h2>
            <p className="text-sm leading-6 text-dena-muted">رشد استعدادها، ارتباط و هم‌افزایی و نگاه نوآفرینانه، چارچوب تجربه باشگاه را تشکیل می‌دهند.</p>
          </Card>
        </div>

        <Card className="space-y-4 rounded-[16px] p-4 md:p-6">
          <h2 className="font-sans text-lg font-bold">آشنایی با بخش‌های باشگاه</h2>
          <p className="text-sm leading-7 text-dena-muted">{intakeEnabled ? "نتیجهٔ عضویت را مدیر دنا دستی ثبت می‌کند. ارزیابی خودکار و تخصیص حمایت فعال نیستند." : "این بخش‌ها فقط معرفی قابلیت‌های پیش‌بینی‌شده هستند؛ عضویت، ارزیابی، پذیرش و تخصیص حمایت هنوز قابل انجام نیستند. هیچ حمایت مالی، شغلی یا مزیت تضمین‌شده‌ای از پیش فرض نمی‌شود."}</p>
          <nav aria-label="معرفی بخش‌های باشگاه" className="grid gap-3 sm:grid-cols-2">
            <Link href="/student/elite-club/register" className="flex min-h-12 items-center rounded-xl border border-dena-border bg-dena-bg p-3 text-sm font-bold text-dena-brand hover:border-dena-brand">آشنایی با ثبت‌نام</Link>
            <Link href="/student/elite-club/evaluation" className="flex min-h-12 items-center rounded-xl border border-dena-border bg-dena-bg p-3 text-sm font-bold text-dena-brand hover:border-dena-brand">آشنایی با ارزیابی</Link>
          </nav>
          <Link href="/student-demo/elite-club" className="inline-flex min-h-11 items-center rounded-xl border border-dena-brand px-4 py-3 text-sm font-bold text-dena-brand">مشاهده نسخه نمایشی با داده ساختگی</Link>
        </Card>
      </div>
    </StudentShell>
  );
}
