import { listServiceRefunds } from "../../../server/finance/service-refunds";
import { RefundRequests } from "../../../components/services/refund-requests";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { Card } from "../../../components/ui/card";
import { ServiceOrderConsent } from "../../../components/institute/service-order-consent";
import { InstituteServiceCallManagement } from "../../../components/institute/service-call-management";
import { ServiceCallFollowUpForm } from "../../../components/institute/service-call-follow-up-form";
import { getServerAccessContext } from "../../../server/access/actor";
import {
  getInstituteServiceOrders, instituteServiceOrderCategories, instituteServiceOrderPageSchema,
  instituteServiceOrderStatuses, type InstituteServiceOrderCategory,
} from "../../../server/institute/service-orders";
import { formatServiceDuration } from "../../../server/institute/service-time-format";

import { counselingCasesEnabled, counselingManagerPageScope } from "@/server/institute/counseling-cases";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "درخواست‌های خدمات | دنا", robots: { index: false, follow: false } };

const statusLabel = {
  awaiting_guardian_consent: "در انتظار تأیید مؤسسه دربارهٔ رضایت",
  awaiting_payment: "در انتظار پرداخت",
  paid: "پرداخت‌شده",
  cancelled: "لغوشده",
} as const;
const statusClass = {
  awaiting_guardian_consent: "bg-amber-100 text-amber-900",
  awaiting_payment: "bg-sky-100 text-sky-900",
  paid: "bg-emerald-100 text-emerald-900",
  cancelled: "bg-slate-100 text-slate-700",
} as const;

const categoryLabel: Record<InstituteServiceOrderCategory, string> = {
  private_tutoring: "تدریس خصوصی",
  consultation: "مشاوره",
  career_guidance: "انتخاب رشته",
  assessment: "ارزیابی",
  support: "پشتیبانی خدمات",
  other: "سایر خدمات",
};

export default async function InstituteServiceOrdersPage({
  searchParams,
}: {
  searchParams: Promise<{ status?: string; category?: string; before?: string }>;
}) {
  if (!process.env.DATABASE_URL || !process.env.BETTER_AUTH_SECRET || !process.env.BETTER_AUTH_URL) redirect("/login");
  const actor = await getServerAccessContext();
  if (!actor) redirect("/login");
  if (!actor.memberships.some((membership) => membership.role === "institute")) notFound();
  const params = await searchParams;
  const parsedPage = instituteServiceOrderPageSchema.safeParse({
    status: params.status === "" ? undefined : params.status,
    category: params.category === "" ? undefined : params.category,
    before: params.before,
  });
  if (!parsedPage.success) notFound();
  const { status, category, before } = parsedPage.data;
  const [result, refunds] = await Promise.all([
    getInstituteServiceOrders(actor.userId, parsedPage.data),
    listServiceRefunds(actor.userId, "institute"),
  ]);
  if (!result.institutes.length) notFound();
  const counselingEnabled = counselingCasesEnabled();
  const managedCounselingCases = counselingEnabled
    ? await counselingManagerPageScope(actor.userId, result.orders.map(({ id }) => id)) : null;

  const ordersHref = (next?: string) => {
    const query = new URLSearchParams();
    if (status) query.set("status", status);
    if (category) query.set("category", category);
    if (next) query.set("before", next);
    const suffix = query.toString();
    return "/institute/service-orders" + (suffix ? "?" + suffix : "");
  };

  return <main id="main-content" dir="rtl" className="min-h-screen bg-[#f8f7fc]">
    <header className="flex min-h-[72px] flex-wrap items-center justify-between gap-4 border-b border-dena-border bg-white px-5 py-4 md:px-8">
      <h1 className="text-xl font-extrabold text-dena-deep">درخواست‌های خدمات</h1>
      <Link href="/account" className="rounded-lg border border-dena-border bg-dena-bg px-4 py-2 text-sm font-bold text-dena-brand">حساب من</Link>
    </header>
    <div className="space-y-6 p-5 md:p-8">
    <div className="flex flex-wrap items-center justify-between gap-4">
      <p className="text-sm font-bold text-dena-brand">خدمات جانبی و تخصصی</p>
      <p className="mt-2 text-sm leading-7 text-dena-muted">درخواست‌های ثبت‌شده برای خدمات این مؤسسه را همراه با وضعیت رضایت و پرداخت پیگیری کنید.</p>
    </div>
    <Card className="border-amber-300 bg-amber-50 text-sm leading-7 text-amber-950">
      ثبت تأیید فقط گواهی مؤسسه دربارهٔ اخذ رضایت برای همان درخواست است. پرداخت آنلاین هنوز فعال نیست؛ وضعیت «در انتظار پرداخت» به معنی دریافت وجه یا شروع خدمت نیست.
    </Card>
    <section aria-labelledby="service-order-summary" className="space-y-3">
      <h2 id="service-order-summary" className="text-lg font-extrabold text-dena-deep">خلاصهٔ همهٔ درخواست‌ها</h2>
      <p className="text-xs text-dena-muted">شمارنده‌ها کل تاریخچهٔ مؤسسه‌های مجاز حساب را پوشش می‌دهند و با فیلترهای فهرست تغییر نمی‌کنند.</p>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <SummaryCard label="همهٔ درخواست‌ها" value={result.summary.total} />
        {Object.entries(result.summary.statuses).map(([status, total]) => (
          <SummaryCard key={status} label={statusLabel[status as keyof typeof statusLabel]} value={total} />
        ))}
      </div>
    </section>
    <section aria-labelledby="service-order-queue" className="space-y-4">
    <h2 id="service-order-queue" className="text-lg font-extrabold text-dena-deep">صف درخواست‌های خدمات</h2>
    {counselingEnabled && !managedCounselingCases && <p className="text-sm text-dena-muted">تخصیص مشاور برای این حساب فعال نیست؛ این اختیار فقط برای مدیر تأییدشدهٔ مؤسسه در دسترس است.</p>}
    <form action="/institute/service-orders" method="get" className="flex flex-wrap items-end gap-3">
      <div className="grid gap-1 text-sm font-bold">
        <label htmlFor="service-queue-category">نوع خدمت</label>
        <select id="service-queue-category" name="category" defaultValue={category ?? ""} className="min-h-11 rounded-lg border border-dena-border bg-white px-3">
          <option value="">همهٔ خدمت‌ها</option>
          {instituteServiceOrderCategories.map((key) => <option key={key} value={key}>{categoryLabel[key]}</option>)}
        </select>
      </div>
      <div className="grid gap-1 text-sm font-bold">
        <label htmlFor="service-queue-status">وضعیت درخواست</label>
        <select id="service-queue-status" name="status" defaultValue={status ?? ""} className="min-h-11 rounded-lg border border-dena-border bg-white px-3">
          <option value="">همهٔ وضعیت‌ها</option>
          {instituteServiceOrderStatuses.map((key) => <option key={key} value={key}>{statusLabel[key]}</option>)}
        </select>
      </div>
      <button type="submit" className="min-h-11 rounded-lg bg-dena-brand px-4 font-bold text-white">اعمال فیلترها</button>
    </form>
    {result.orders.length === 0 ? <Card className="space-y-2">
      <p className="text-sm leading-7 text-dena-muted">
        {before ? "درخواست قدیمی‌تری پیدا نشد." : status || category ? "درخواستی مطابق فیلترها پیدا نشد." : "هنوز درخواستی ثبت نشده است."}
      </p>
    </Card> : <>
      <p className="text-xs text-dena-muted">نمایش {result.orders.length.toLocaleString("fa-IR")} درخواست در این صفحه</p>
      <ul aria-label="درخواست‌های این صفحه" className="grid gap-4 md:grid-cols-2">
        {result.orders.map((order) => <li key={order.id}><Card className="h-full min-w-0 space-y-4 break-words rounded-xl">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div><p className="text-xs font-bold text-dena-brand">کد درخواست {order.id.slice(0, 8)}</p>
              <h3 className="mt-2 text-lg font-extrabold text-dena-deep">{order.title}</h3></div>
            <span className={`rounded-full px-3 py-1.5 text-xs font-bold ${statusClass[order.status]}`}>{statusLabel[order.status]}</span>
          </div>
          {managedCounselingCases?.has(order.id) &&
            <Link href={`/institute/service-orders/${order.id}/counseling`} className="inline-flex min-h-11 items-center text-sm font-bold text-dena-brand">تخصیص مشاور</Link>}
          <dl className="grid gap-3 rounded-xl bg-dena-bg p-4 text-sm">
            <div className="flex flex-wrap justify-between gap-3"><dt className="text-dena-muted">قیمت زمان ثبت درخواست</dt><dd className="font-bold text-dena-deep">{order.priceToman.toLocaleString("fa-IR")} تومان</dd></div>
            <div className="flex flex-wrap justify-between gap-3"><dt className="text-dena-muted">رضایت سرپرست</dt><dd className="font-bold text-dena-deep">{!order.guardianConsentRequired ? "در تعریف خدمت الزامی نیست" : order.guardianConsentConfirmedAt ? "تأیید مؤسسه ثبت شده" : "در انتظار تأیید مؤسسه"}</dd></div>
            {order.guardianConsentRequired && order.guardianConsentConfirmedAt && <div className="flex flex-wrap justify-between gap-3"><dt className="text-dena-muted">زمان ثبت تأیید</dt><dd className="font-bold text-dena-deep">{new Intl.DateTimeFormat("fa-IR", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Tehran" }).format(order.guardianConsentConfirmedAt)}</dd></div>}
            <div className="flex flex-wrap justify-between gap-3"><dt className="text-dena-muted">سهمیهٔ خریداری‌شده</dt><dd className="text-left font-bold text-dena-deep">{order.includedMinutes === null ? "بدون سهمیهٔ زمانی" : `${order.includedMinutes.toLocaleString("fa-IR")} دقیقه · ${order.validityDays?.toLocaleString("fa-IR")} روز اعتبار`}</dd></div>
            {order.includedMinutes !== null && <>
              <div className="flex flex-wrap justify-between gap-3"><dt className="text-dena-muted">مصرف ثبت‌شده</dt><dd className="text-left font-bold text-dena-deep">{formatServiceDuration(order.consumedSeconds)}</dd></div>
              <div className="flex flex-wrap justify-between gap-3"><dt className="text-dena-muted">ماندهٔ ثبت‌شده</dt><dd className="text-left font-bold text-dena-deep">{order.status === "paid" ? formatServiceDuration(order.remainingSeconds) : "پس از پرداخت فعال می‌شود"}</dd></div>
            </>}
            <div className="flex flex-wrap justify-between gap-3"><dt className="text-dena-muted">تاریخ ثبت</dt><dd className="font-bold text-dena-deep">{new Intl.DateTimeFormat("fa-IR", { dateStyle: "medium", timeZone: "Asia/Tehran" }).format(order.createdAt)}</dd></div>
          </dl>
          {order.category === "private_tutoring" ? <Link href="/institute/private-teacher-bookings"
              className="inline-flex min-h-11 items-center rounded-xl border border-dena-brand bg-white px-4 py-2 text-sm font-bold text-dena-brand">
            مدیریت نوبت تدریس خصوصی
          </Link> : <InstituteServiceCallManagement
            orderId={order.id}
            orderStatus={order.status}
            remainingSeconds={order.remainingSeconds}
            calls={order.calls.map((call) => ({
              ...call, scheduledAt: call.scheduledAt.toISOString(), noShowAt: call.noShowAt?.toISOString() ?? null,
              canRecordNoShow: call.status === "scheduled" && call.scheduledAt.getTime() <= Date.now(),
            }))}
          />}
          {order.calls.filter((call) => call.status === "ended").map((call) => (
            <ServiceCallFollowUpForm key={call.id} callId={call.id} initial={call.followUp} />
          ))}
          {order.status === "paid" && <Link href={`/service-orders/${order.id}/messages`}
            className="inline-flex min-h-11 items-center justify-center rounded-xl border border-dena-brand bg-white px-4 py-2 text-sm font-bold text-dena-brand">
            گفت‌وگوی امن با دانش‌آموز
          </Link>}
          {order.status === "awaiting_guardian_consent" && <ServiceOrderConsent orderId={order.id} />}
        </Card></li>)}
      </ul>
    </>}
    {(before || result.nextCursor) && <nav aria-label="صفحه‌بندی صف خدمات" className="flex flex-wrap gap-3">
      {before && <Link href={ordersHref()} className="inline-flex min-h-11 items-center rounded-lg border border-dena-border bg-white px-4 font-bold text-dena-brand">درخواست‌های جدیدتر</Link>}
      {result.nextCursor && <Link href={ordersHref(result.nextCursor)} className="inline-flex min-h-11 items-center rounded-lg border border-dena-border bg-white px-4 font-bold text-dena-brand">درخواست‌های قدیمی‌تر</Link>}
    </nav>}
    </section>
    <RefundRequests rows={refunds} canReview/>
    </div>
  </main>;
}

function SummaryCard({ label, value }: { label: string; value: number }) {
  return <Card className="space-y-2"><p className="text-sm text-dena-muted">{label}</p><p className="text-2xl font-extrabold text-dena-brand">{value.toLocaleString("fa-IR")}</p></Card>;
}
