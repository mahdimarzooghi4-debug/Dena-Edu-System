import Link from "next/link";
import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { InstituteServiceForm } from "../../../../components/institute/service-form";
import { getServerAccessContext } from "../../../../server/access/actor";
import { getInstituteScopes } from "../../../../server/institute/scopes";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "تعریف خدمت | پنل مؤسسه", robots: { index: false, follow: false } };

export default async function NewInstituteServicePage() {
  if (!process.env.DATABASE_URL || !process.env.BETTER_AUTH_SECRET || !process.env.BETTER_AUTH_URL) redirect("/login");
  const actor = await getServerAccessContext();
  if (!actor) redirect("/login");
  if (!actor.memberships.some((membership) => membership.role === "institute")) notFound();
  const institutes = await getInstituteScopes(actor.userId);
  if (!institutes.length) notFound();
  return <main id="main-content" dir="rtl" className="min-h-screen bg-[#f8f7fc]">
    <header className="flex min-h-[72px] flex-wrap items-center justify-between gap-3 border-b border-dena-border bg-white px-5 py-4 md:px-8">
      <h1 className="min-w-0 break-words text-xl font-extrabold text-dena-deep">تعریف خدمت جدید</h1>
      <Link href="/institute/services" className="text-sm font-bold text-dena-brand hover:underline">بازگشت به خدمات</Link>
    </header>
    <div className="space-y-6 p-5 md:p-8">
    <p className="text-sm font-bold text-dena-brand">کاتالوگ مؤسسه</p>
      <p className="mt-2 text-sm leading-7 text-dena-muted">اطلاعاتی را وارد کنید که پیش از خرید باید برای دانش‌آموز روشن باشد.</p>
    <InstituteServiceForm institutes={institutes} />
  </div>
  </main>;
}
