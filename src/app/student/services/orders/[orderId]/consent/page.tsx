import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { z } from "zod";
import { StudentShell } from "@/components/student/student-shell";
import { Card } from "@/components/ui/card";
import { getServerAccessContext } from "@/server/access/actor";
import { getStudentServiceOrder } from "@/server/student/service-orders";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "پیگیری رضایت سرپرست | دنا", robots: { index: false, follow: false } };

export default async function StudentServiceOrderConsentPage({ params }: { params: Promise<{ orderId: string }> }) {
  if (!process.env.DATABASE_URL || !process.env.BETTER_AUTH_SECRET || !process.env.BETTER_AUTH_URL) redirect("/login");
  const actor = await getServerAccessContext();
  if (!actor) redirect("/login");
  if (!actor.memberships.some((membership) => membership.role === "student")) notFound();
  const { orderId } = await params;
  if (!z.uuid().safeParse(orderId).success) notFound();
  const order = await getStudentServiceOrder(actor.userId, orderId);
  if (!order) notFound();
  const back = "/student/services/orders/" + order.id;
  if (order.status !== "awaiting_guardian_consent" || !order.guardianConsentRequired || order.guardianConsentConfirmedAt) redirect(back);
  return <StudentShell active="services" title="پیگیری رضایت سرپرست" mobileNav="service" mobileServiceActive="orders">
    <div className="mx-auto max-w-2xl space-y-5">
      <Link href={back} className="text-sm font-bold text-dena-brand hover:underline">بازگشت به جزئیات درخواست</Link>
      <Card className="min-w-0 space-y-4 break-words rounded-xl p-4 md:p-6">
        <h2 className="text-xl font-extrabold text-dena-deep">در انتظار تأیید مؤسسه</h2>
        <p className="text-sm leading-7">{order.title} · {order.instituteName}</p>
        <p className="rounded-xl bg-amber-50 p-4 text-sm leading-7 text-amber-950">مؤسسه هنوز دریافت رضایت سرپرست برای همین درخواست را ثبت نکرده است. تا تأیید مؤسسه، پرداخت و ارائهٔ خدمت مجاز نیست. پس از تأیید نیز شرایط مستقل پرداخت و جلسه باید برقرار باشند.</p>
        <p className="text-xs leading-7 text-dena-muted">دانش‌آموز نمی‌تواند از این صفحه رضایت را تأیید کند. برای مشاهده وضعیت ثبت‌شده، صفحه را دوباره بارگذاری کنید.</p>
        <a href={back + "/consent"} className="inline-flex min-h-11 items-center rounded-xl border border-dena-brand px-4 text-sm font-bold text-dena-brand">بررسی دوباره وضعیت</a>
      </Card>
    </div>
  </StudentShell>;
}
