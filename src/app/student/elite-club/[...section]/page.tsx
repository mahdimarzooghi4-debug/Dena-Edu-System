import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { Card } from "@/components/ui/card";
import { StudentShell } from "@/components/student/student-shell";
import { eliteIntakeEnabled, getOwnEliteIntake } from "@/server/elite/intake";
import { getServerAccessContext } from "@/server/access/actor";
import { EliteServiceCommand } from "@/components/elite/service-command";
import { eliteRequestStatuses, eliteServiceTitles, isEliteServiceCategory } from "@/domain/access/elite-services";
import { eliteTehranZone } from "@/domain/access/elite-service-schedule";
import { eliteScheduleResponsesEnabled, eliteSchedulesEnabled, listOwnEliteServiceSchedules } from "@/server/elite/schedules";
import { eliteServicesEnabled, listMemberEliteServices } from "@/server/elite/services";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "معرفی بخش‌های باشگاه نخبگان | دنا", robots: { index: false, follow: false } };

// Compatibility for the known PR #44 preview routes. No route segment is
// evidence of membership, eligibility, an application, or a real opportunity.
const sections = {
  register: { title: "ثبت‌نام در باشگاه", detail: "گردش‌کار ثبت درخواست عضویت هنوز فعال نیست." },
  evaluation: { title: "ارزیابی باشگاه", detail: "پرسش‌ها، معیارها، ثبت پاسخ و نتیجهٔ ارزیابی نیازمند قرارداد عملیاتی هستند." },
  member: { title: "عضویت در باشگاه", detail: "وضعیت عضویت حساب قابل تعیین نیست." },
  "educational-support": { title: "حمایت آموزشی", detail: "فهرست واقعی فرصت‌ها و شرایط دریافت حمایت آموزشی هنوز در دسترس نیست." },
  "teaching-support": { title: "حمایت تدریس", detail: "فرصت‌های واقعی همکاری آموزشی و فرایند پذیرش هنوز در دسترس نیست." },
  "welfare-support": { title: "حمایت رفاهی", detail: "فهرست واقعی خدمات رفاهی و شرایط دریافت آن‌ها هنوز در دسترس نیست." },
  "business-support": { title: "حمایت کسب‌وکار", detail: "فرصت‌ها و شرایط حمایت کسب‌وکار هنوز در دسترس نیست." },
} as const;

const legacyDetails: Record<string, { id: string; states: readonly string[] }> = {
  "educational-support": { id: "communication-skills", states: ["active", "not-eligible", "pending", "request-submitted"] },
  "teaching-support": { id: "alborz-math-10", states: ["interest-submitted"] },
  "welfare-support": { id: "sample-one", states: ["active", "ended", "not-eligible", "pending", "request-submitted"] },
  "business-support": { id: "sample-one", states: ["active", "ended", "interest-submitted", "not-eligible", "pending", "request-submitted"] },
};

function knownPath(path: string[]) {
  const [section, second, third] = path;
  if (!Object.hasOwn(sections, section) || path.length > 3) return false;
  if (path.length === 1) return true;
  if (section === "evaluation") {
    return (path.length === 2 && second === "question") ||
      (path.length === 3 && second === "status" && ["submitted", "pending", "completed", "result", "member-result"].includes(third));
  }
  if (!Object.hasOwn(legacyDetails, section)) return false;
  const legacy = legacyDetails[section];
  return second === legacy.id && (path.length === 2 || (path.length === 3 && legacy.states.includes(third)));
}

export default async function StudentEliteClubSection({ params, searchParams }: { params: Promise<{ section: string[] }>; searchParams: Promise<{ cursor?: string | string[] }> }) {
  if (!process.env.DATABASE_URL || !process.env.BETTER_AUTH_SECRET || !process.env.BETTER_AUTH_URL) redirect("/login");
  const actor = await getServerAccessContext();
  if (!actor) redirect("/login");
  if (!actor.memberships.some((membership) => membership.role === "student")) notFound();
  const { section } = await params;
  if (!knownPath(section)) notFound();
  if (eliteIntakeEnabled() && section.length === 1 && section[0] === "register") redirect("/student/elite-club");
  if (eliteIntakeEnabled() && section.length === 1 && section[0] === "member") {
    const application = await getOwnEliteIntake(actor.userId);
    if (application?.status !== "approved") notFound();
    return <StudentShell active="elite" title="باشگاه نخبگان">
      <Card className="mx-auto max-w-2xl space-y-4 rounded-xl p-5">
        <h2 className="text-xl font-extrabold">عضویت تأییدشدهٔ باشگاه نخبگان</h2>
        <p>شمارهٔ پیگیری: <bdi>{application.id}</bdi></p>
        <p>عضویت به معنای اختصاص حمایت یا خدمات نیست.</p>
        <Link href="/student/elite-club" className="text-sm font-bold text-dena-brand">بازگشت به باشگاه نخبگان</Link>
      </Card>
    </StudentShell>;
  }
  const category = section[0];
  if (eliteServicesEnabled() && section.length === 1 && isEliteServiceCategory(category)) {
    const { cursor } = await searchParams;
    const page = await listMemberEliteServices(actor.userId, category, typeof cursor === "string" ? cursor : undefined);
    const timing = eliteSchedulesEnabled() && page
      ? await listOwnEliteServiceSchedules(actor.userId, page.items.flatMap((offer) => offer.requestId ? [offer.requestId] : []))
      : [];
    const latest = new Map(timing.map((item) => [item.requestId, item]));
    const clock = new Intl.DateTimeFormat("fa-IR", { dateStyle: "long", timeStyle: "short", timeZone: eliteTehranZone });
    const base = "/student/elite-club/" + category;
    return <StudentShell active="elite" title="باشگاه نخبگان">
      <section className="min-w-0 space-y-4 md:space-y-6">
        <Link href="/student/elite-club" className="text-sm font-bold text-dena-brand">بازگشت به باشگاه نخبگان</Link>
        <h2 className="text-xl font-extrabold">{eliteServiceTitles[category]}</h2>
        {!page ? <p role="status">ثبت درخواست فقط برای اعضای تأییدشدهٔ باشگاه امکان‌پذیر است.</p> : <>
          <p>{category === "teaching-support"
            ? "اعلام علاقه، استخدام یا ارجاع به دانش‌آموز نیست و دسترسی پشتیبان تحصیلی ایجاد نمی‌کند."
            : "اعلام علاقه و بررسی آن به معنی ثبت‌نام قطعی، پرداخت یا دریافت خدمت نیست."}</p>
          {!page.items.length ? <p role="status">در این صفحه فرصتی برای نمایش نیست.</p> :
            <ul className="space-y-3">{page.items.map((offer) => {
              const timing = offer.requestId ? latest.get(offer.requestId) : undefined;
              return <li key={offer.id}>
              <Card className="min-w-0 space-y-3 p-4 [overflow-wrap:anywhere]">
                <h3 className="font-bold">{offer.title}</h3>
                <p className="whitespace-pre-wrap text-sm">{offer.description}</p>
                {!offer.published && <p>امکان ثبت درخواست جدید بسته است.</p>}
                {offer.status ? <>
                  <p role="status">{eliteRequestStatuses[offer.status]}</p>
                  <p className="text-sm">شمارهٔ درخواست: <bdi>{offer.requestId}</bdi></p>
                  {timing?.startsAt && <p>زمان پیشنهادی: <time dateTime={timing.startsAt.toISOString()}>{clock.format(timing.startsAt)}</time> به وقت تهران</p>}
                  {eliteScheduleResponsesEnabled() && timing?.startsAt && (timing.decision ? <p role="status">{timing.decision === "accepted" ? "زمان پیشنهادی را پذیرفتید." : "زمان پیشنهادی را نپذیرفتید."}</p> :
                    timing.canRespond ? <div className="flex flex-wrap gap-3">
                      <EliteServiceCommand target="student" scope="schedules" fields={{ requestId: timing.requestId, expectedRevision: String(timing.revision), decision: "accepted" }} label="پذیرش زمان پیشنهادی" />
                      <EliteServiceCommand target="student" scope="schedules" fields={{ requestId: timing.requestId, expectedRevision: String(timing.revision), decision: "declined" }} label="نپذیرفتن زمان پیشنهادی" />
                    </div> : <p>مهلت پاسخ به زمان پیشنهادی گذشته است.</p>)}
                  {timing?.action === "cancel" && <p>زمان پیشنهادی لغو شده است.</p>}
                  {timing && <p className="text-sm text-dena-muted">این وضعیت رزرو، ثبت حضور یا دریافت خدمت نیست.</p>}
                </> : offer.published && <EliteServiceCommand target="student" fields={{ offerId: offer.id }} label="ثبت اعلام علاقه" />}
              </Card>
            </li>;})}</ul>}
          {page.next && <Link href={base + "?cursor=" + page.next} className="text-dena-brand">صفحهٔ بعد فرصت‌ها</Link>}
          {cursor && <Link href={base} className="block text-dena-brand">صفحهٔ اول فرصت‌ها</Link>}
        </>}
      </section>
    </StudentShell>;
  }
  const content = sections[section[0] as keyof typeof sections];
  return <StudentShell active="elite" title="باشگاه نخبگان">
    <Card className="mx-auto min-w-0 max-w-2xl space-y-5 break-words rounded-[22px] p-5 md:p-6">
      <Link href="/student/elite-club" className="text-sm font-bold text-dena-brand">بازگشت به باشگاه نخبگان</Link>
      <h2 className="text-xl font-extrabold">{content.title}</h2>
      <p role="status" className="rounded-xl border border-amber-300 bg-amber-50 p-4 text-sm leading-7 text-amber-950">دسترسی عملیاتی این بخش فعال نیست.</p>
      <p className="text-sm leading-7 text-dena-muted">{content.detail} هیچ وضعیت واقعی از نشانی این صفحه استنباط نمی‌شود.</p>
      <p className="text-sm leading-7 text-dena-muted">در نسخه نمایشی، همه اطلاعات نمونه‌اند و هیچ درخواست، پاسخ، عضویت یا حمایت واقعی ثبت نمی‌شود.</p>
      <Link href="/student-demo/elite-club" className="inline-flex min-h-11 items-center rounded-xl border border-dena-brand px-4 py-3 text-sm font-bold text-dena-brand">ورود به پیش‌نمایش جداگانه باشگاه</Link>
    </Card>
  </StudentShell>;
}
