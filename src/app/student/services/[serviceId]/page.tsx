import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { z } from "zod";
import { StudentShell } from "@/components/student/student-shell";
import { Card } from "@/components/ui/card";
import { ServiceOrderAction } from "@/components/student/service-order-action";
import { getServerAccessContext } from "@/server/access/actor";
import { getStudentServiceCatalog } from "@/server/institute/services";
import { getLatestStudentServiceOrder } from "@/server/student/service-orders";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "جزئیات خدمت | دنا", robots: { index: false, follow: false } };
const categories: Record<string, string> = {
  private_tutoring: "تدریس خصوصی",
  consultation: "مشاوره", career_guidance: "انتخاب رشته و مسیر شغلی",
  assessment: "ارزیابی آموزشی", support: "پشتیبانی آموزشی", other: "سایر خدمات",
};
const statuses: Record<string, string> = {
  awaiting_guardian_consent: "در انتظار تأیید مؤسسه دربارهٔ رضایت",
  awaiting_payment: "در انتظار پرداخت", paid: "پرداخت‌شده", cancelled: "لغوشده",
};

export default async function StudentServiceDetailPage({ params }: { params: Promise<{ serviceId: string }> }) {
  if (!process.env.DATABASE_URL || !process.env.BETTER_AUTH_SECRET || !process.env.BETTER_AUTH_URL) redirect("/login");
  const actor = await getServerAccessContext();
  if (!actor) redirect("/login");
  if (!actor.memberships.some((membership) => membership.role === "student")) notFound();
  const { serviceId } = await params;
  if (!z.uuid().safeParse(serviceId).success) notFound();
  const [catalog, order] = await Promise.all([
    getStudentServiceCatalog(serviceId), getLatestStudentServiceOrder(actor.userId, serviceId),
  ]);
  const service = catalog.services[0];
  if (!service) notFound();
  return <StudentShell active="services" title="جزئیات خدمت" mobileNav="service" mobileServiceActive="center">
    <div className="mx-auto max-w-3xl space-y-5">
      <Link href="/student/services" className="text-sm font-bold text-dena-brand hover:underline">بازگشت به مرکز خدمات</Link>
      <Card className="min-w-0 space-y-4 break-words rounded-xl p-4 md:p-6">
        <p className="text-xs font-bold text-dena-brand">{service.instituteName} · {categories[service.category] ?? "خدمت آموزشی"}</p>
        <h2 className="break-words text-xl font-extrabold">{service.title}</h2>
        <p className="whitespace-pre-wrap text-sm leading-7 text-dena-muted">{service.description}</p>
        <dl className="grid gap-3 rounded-xl bg-dena-bg p-4 text-sm sm:grid-cols-2">
          <div><dt className="text-dena-muted">هزینهٔ فعلی اعلام‌شده</dt><dd className="font-bold">{service.priceToman.toLocaleString("fa-IR")} تومان</dd></div>
          <div><dt className="text-dena-muted">سهمیه زمانی</dt><dd>{service.includedMinutes === null ? "ندارد" : service.includedMinutes.toLocaleString("fa-IR") + " دقیقه"}</dd></div>
          <div><dt className="text-dena-muted">اعتبار تعریف‌شده</dt><dd>{service.validityDays === null ? "اعلام نشده" : service.validityDays.toLocaleString("fa-IR") + " روز"}</dd></div>
          <div><dt className="text-dena-muted">رضایت سرپرست برای درخواست جدید</dt><dd>{service.guardianConsentRequired ? "لازم است" : "در تعریف خدمت الزامی نیست"}</dd></div>
        </dl>
        <section className="rounded-xl border border-dena-border p-4">
          <h3 className="font-bold">شرایط لغو و بازپرداخت</h3>
          <p className="mt-2 whitespace-pre-wrap text-sm leading-7">{service.cancellationPolicy}</p>
        </section>
      </Card>
      <Card className="min-w-0 space-y-4 break-words rounded-xl p-4 md:p-6">
        <h2 className="text-lg font-extrabold">ثبت و پیگیری درخواست</h2>
        <p className="text-sm leading-7 text-dena-muted">ثبت درخواست به معنی خرید یا تعیین نوبت نیست. در صورت لزوم، مؤسسه باید رضایت سرپرست را برای همان درخواست تأیید کند. پرداخت آنلاین فعال نیست و زمان جلسه جداگانه ثبت می‌شود.</p>
        {order && <div className="space-y-2 rounded-xl bg-dena-bg p-4 text-sm">
          <p className="font-bold">آخرین درخواست: {statuses[order.status] ?? "نامشخص"}</p>
          <p>مبلغ ثبت‌شده در آن درخواست: {order.priceToman.toLocaleString("fa-IR")} تومان</p>
          <Link href={`/student/services/orders/${order.id}`} className="block font-bold text-dena-brand hover:underline">جزئیات آخرین درخواست</Link>
        </div>}
        <ServiceOrderAction key={order ? order.id + ":" + order.status : service.id} serviceId={service.id}
          guardianConsentRequired={service.guardianConsentRequired} order={order ?? undefined} />
        <Link href="/student/services/orders" className="block text-sm font-bold text-dena-brand hover:underline">همه درخواست‌های من</Link>
      </Card>
    </div>
  </StudentShell>;
}
