import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { z } from "zod";
import { getStudentPrivateTeacherAppointment } from "@/server/institute/private-teacher-bookings";
import { StudentShell } from "@/components/student/student-shell";
import { Card } from "@/components/ui/card";
import { ServiceOrderAction } from "@/components/student/service-order-action";
import { getServerAccessContext } from "@/server/access/actor";
import { getStudentServiceOrder } from "@/server/student/service-orders";
import { formatServiceDuration } from "@/server/institute/service-time-format";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "جزئیات درخواست خدمت | دنا", robots: { index: false, follow: false } };
const labels: Record<string, string> = {
  awaiting_guardian_consent: "در انتظار تأیید مؤسسه دربارهٔ رضایت",
  awaiting_payment: "در انتظار پرداخت", paid: "پرداخت‌شده", cancelled: "لغوشده",
};
const callLabels: Record<string, string> = { scheduled: "زمان‌بندی‌شده", started: "شروع‌شده", ended: "پایان‌یافته", cancelled: "لغوشده" };
const date = (value: Date) => new Intl.DateTimeFormat("fa-IR", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Tehran" }).format(value);

export default async function StudentServiceOrderDetailPage({ params }: { params: Promise<{ orderId: string }> }) {
  if (!process.env.DATABASE_URL || !process.env.BETTER_AUTH_SECRET || !process.env.BETTER_AUTH_URL) redirect("/login");
  const actor = await getServerAccessContext();
  if (!actor) redirect("/login");
  if (!actor.memberships.some((membership) => membership.role === "student")) notFound();
  const { orderId } = await params;
  if (!z.uuid().safeParse(orderId).success) notFound();
  const order = await getStudentServiceOrder(actor.userId, orderId);
  if (!order) notFound();
  const privateAppointment = await getStudentPrivateTeacherAppointment(actor.userId, orderId);
  return <StudentShell active="services" title="جزئیات درخواست خدمت" mobileNav="service" mobileServiceActive="orders">
    <div className="mx-auto max-w-3xl space-y-5">
      {privateAppointment && <Card className="space-y-2 p-4" aria-label="نوبت تدریس خصوصی">
        <h2 className="font-extrabold">نوبت تدریس خصوصی</h2>
        <p>معلم: {privateAppointment.teacherName}</p>
        <p>زمان تهران: {date(privateAppointment.scheduledAt)}</p>
        <p>{privateAppointment.durationMinutes === null ? "مدت ثبت نشده" : "مدت: " + privateAppointment.durationMinutes.toLocaleString("fa-IR") + " دقیقه"}</p>
        <p className="text-sm text-dena-muted">این نوبت هنوز امکان ورود به تماس تصویری ندارد.</p>
      </Card>}
      <Link href="/student/services/orders" className="text-sm font-bold text-dena-brand hover:underline">بازگشت به درخواست‌های من</Link>
      <Card className="min-w-0 space-y-4 break-words rounded-xl p-4 md:p-6">
        <p className="text-xs font-bold text-dena-brand">{order.instituteName}</p>
        <h2 className="text-xl font-extrabold">{order.title}</h2>
        <dl className="grid gap-3 rounded-xl bg-dena-bg p-4 text-sm sm:grid-cols-2">
          <div><dt className="text-dena-muted">وضعیت درخواست</dt><dd className="font-bold">{labels[order.status] ?? "نامشخص"}</dd></div>
          <div><dt className="text-dena-muted">مبلغ ثبت‌شده درخواست</dt><dd className="font-bold">{order.priceToman.toLocaleString("fa-IR")} تومان</dd></div>
          <div><dt className="text-dena-muted">زمان ثبت</dt><dd>{date(order.createdAt)}</dd></div>
          <div><dt className="text-dena-muted">رضایت سرپرست</dt><dd>{!order.guardianConsentRequired ? "در تعریف درخواست الزامی نیست" : order.guardianConsentConfirmedAt ? "تأیید مؤسسه ثبت شده" : "تأیید مؤسسه ثبت نشده"}</dd></div>
          <div><dt className="text-dena-muted">سهمیه زمانی</dt><dd>{order.includedMinutes === null ? "ندارد" : order.includedMinutes.toLocaleString("fa-IR") + " دقیقه"}</dd></div>
          {order.includedMinutes !== null && <div><dt className="text-dena-muted">ماندهٔ ثبت‌شده</dt><dd>{order.status === "paid" ? formatServiceDuration(order.remainingSeconds) : "پس از پرداخت فعال می‌شود"}</dd></div>}
          <div><dt className="text-dena-muted">اعتبار تعریف‌شده</dt><dd>{order.validityDays === null ? "اعلام نشده" : order.validityDays.toLocaleString("fa-IR") + " روز"}</dd></div>
        </dl>
        {order.status === "awaiting_guardian_consent" && <Link href={"/student/services/orders/" + order.id + "/consent"} className="block text-sm font-bold text-dena-brand hover:underline">پیگیری رضایت سرپرست</Link>}
        <ServiceOrderAction serviceId={order.serviceId} guardianConsentRequired={order.guardianConsentRequired} order={order} allowRetry={false} />
        {order.status === "paid" && <Link href={`/service-orders/${order.id}/messages`} className="block text-sm font-bold text-dena-brand hover:underline">پیام امن به مؤسسه</Link>}
      </Card>
      <Card className="min-w-0 space-y-4 break-words rounded-xl p-4 md:p-6">
        <h2 className="text-lg font-extrabold">جلسات ثبت‌شده</h2>
        {order.calls.length ? <ul className="space-y-4">{order.calls.map((call) => <li key={call.id} className="space-y-2 border-b border-dena-border pb-4 last:border-0">
          <p className="font-bold">{call.noShowAt ? "عدم حضور ثبت‌شده" : callLabels[call.status] ?? "نامشخص"} · <time dateTime={call.scheduledAt.toISOString()}>{date(call.scheduledAt)}</time></p>
          {call.followUp && <section aria-label="خلاصه و پیگیری جلسه" className="space-y-2 rounded-xl bg-dena-bg p-4">
            <h3 className="font-bold">خلاصهٔ قابل‌مشاهدهٔ جلسه</h3>
            <p className="whitespace-pre-wrap text-sm leading-7">{call.followUp.summary}</p>
            {call.followUp.nextSteps.length > 0 && <ol className="list-decimal space-y-1 pe-5 text-sm">{call.followUp.nextSteps.map((step, index) => <li key={index}>{step}</li>)}</ol>}
          </section>}
        </li>)}</ul> : <p className="text-sm text-dena-muted">هنوز زمانی برای جلسه ثبت نشده است.</p>}
        <p className="text-xs leading-7 text-dena-muted">برای ورود به جلسه مجاز و پیگیری بازپرداخت از فهرست درخواست‌ها استفاده کنید. این نما وضعیت پرداخت، سهمیه یا زمان جلسه را تغییر نمی‌دهد.</p>
      </Card>
    </div>
  </StudentShell>;
}
