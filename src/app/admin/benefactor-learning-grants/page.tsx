import { sql } from "drizzle-orm";
import { getDb } from "@/db";
import { memberships } from "@/db/schema";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { AdminShell } from "@/components/admin/admin-shell";
import { BenefactorGrantForm } from "@/components/admin/benefactor-grant-form";
import { Card } from "@/components/ui/card";
import { getServerAccessContext } from "@/server/access/actor";

export const dynamic = "force-dynamic";
export const metadata = { title: "مجوز گزارش حامیان | دنا", robots: { index: false, follow: false } };

export default async function AdminBenefactorLearningGrantsPage() {
  if (!process.env.DATABASE_URL || !process.env.BETTER_AUTH_SECRET || !process.env.BETTER_AUTH_URL) redirect("/login");
  const actor = await getServerAccessContext();
  if (!actor) redirect("/login");
  if (!actor.memberships.some((membership) => membership.role === "admin")) notFound();
  const records = await getDb().execute<{ id: string; course_title: string; benefactor_name: string; revoked: boolean }>(sql`
    SELECT g.id, c.title AS course_title, b.name AS benefactor_name, g.revoked_at IS NOT NULL AS revoked
    FROM dena_benefactor_learning_grants g
    JOIN dena_benefactor_recipients r ON r.id = g.recipient_id
    JOIN dena_verified_entities b ON b.id = r.benefactor_id AND b.role = 'benefactor'
    JOIN dena_student_enrollments e ON e.id = g.enrollment_id AND e.student_user_id = r.student_user_id
    JOIN dena_courses c ON c.id = e.course_id
    WHERE EXISTS (SELECT 1 FROM ${memberships} m
      WHERE m.user_id = ${actor.userId} AND m.role = 'admin' AND m.status = 'active')
    ORDER BY g.confirmed_at DESC, g.id DESC LIMIT 25
  `);
  return <AdminShell active="benefactor-learning-grants" canHandleSupport={actor.memberships.some((membership) =>
    membership.role === "admin" && membership.canHandleTechnicalSupport)}>
    <main id="main-content" className="mx-auto max-w-5xl space-y-5 p-4 md:p-8">
      <Link href="/admin/benefactors" className="text-sm font-bold text-dena-brand hover:underline">مشاهدهٔ فهرست حامیان و شناسهٔ هر حامی</Link>
      <h1 className="text-xl font-extrabold">دسترسی حامی به گزارش آموزشی ناشناس</h1>
      <p className="text-sm leading-7 text-dena-muted">این فرم فقط مجوز گزارش را ثبت یا لغو می‌کند. پرداختی انجام نمی‌شود. مجوز جدید فقط پس از تطبیق مدرک مستقل پرداخت با همین ثبت‌نام و همین حامی ثبت شود.</p>
      <div className="grid gap-4 md:grid-cols-2">
        <Card><BenefactorGrantForm action="grant" /></Card>
        <Card><BenefactorGrantForm action="revoke" /></Card>
      </div>
      <Card className="space-y-3">
        <h2 className="font-extrabold">۲۵ مجوز اخیر</h2>
        {!records.length ? <p className="text-sm text-dena-muted">هنوز مجوزی ثبت نشده است.</p> :
          <ul className="divide-y divide-dena-border">{records.map((record) => <li key={record.id} className="space-y-1 py-3 text-sm">
            <p>{record.benefactor_name} · {record.course_title}</p>
            <p>{record.revoked ? "مجوز لغوشده" : "مجوز لغو نشده"} · <bdi>{record.id}</bdi></p>
          </li>)}</ul>}
      </Card>
    </main>
  </AdminShell>;
}
