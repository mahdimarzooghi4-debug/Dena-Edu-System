import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { z } from "zod";
import { Card } from "@/components/ui/card";
import { CounselingAssignmentForm } from "@/components/institute/counseling-assignment-form";
import { getServerAccessContext } from "@/server/access/actor";
import { counselingCasesEnabled, getCounselingCaseForManager } from "@/server/institute/counseling-cases";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  title: "تخصیص پروندهٔ مشاوره | دنا", robots: { index: false, follow: false },
};

export default async function CounselingCaseManagerPage({ params }: { params: Promise<{ orderId: string }> }) {
  if (!counselingCasesEnabled()) notFound();
  if (!process.env.DATABASE_URL || !process.env.BETTER_AUTH_SECRET || !process.env.BETTER_AUTH_URL) redirect("/login");
  const actor = await getServerAccessContext();
  if (!actor) redirect("/login");
  if (!actor.memberships.some((m) => m.role === "institute")) notFound();
  const { orderId } = await params;
  if (!z.uuid().safeParse(orderId).success) notFound();
  const item = await getCounselingCaseForManager(actor.userId, orderId);
  if (!item) notFound();
  return <main id="main-content" dir="rtl" className="mx-auto max-w-3xl space-y-4 p-5">
    <Link href="/institute/service-orders" className="text-sm font-bold text-dena-brand">بازگشت به درخواست‌های خدمات</Link>
    <h1 className="text-xl font-extrabold">تخصیص پروندهٔ مشاوره</h1>
    <Card className="space-y-4 p-5">
      <h2 className="text-lg font-bold">{item.order.title}</h2>
      <p className="text-sm text-dena-muted">فقط همکار مستقل فعال همین مؤسسه قابل انتخاب است. این تخصیص حق مالی، مجوز تماس یا دسترسی به پرونده‌های دیگر ایجاد نمی‌کند.</p>
      <CounselingAssignmentForm orderId={item.order.id} assignment={item.assignment} candidates={item.candidates} />
    </Card>
  </main>;
}
