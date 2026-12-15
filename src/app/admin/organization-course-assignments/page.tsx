import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { AdminShell } from "@/components/admin/admin-shell";
import { OrganizationCourseAssignmentForm } from "@/components/admin/organization-course-assignment-form";
import { Card } from "@/components/ui/card";
import { getServerAccessContext } from "@/server/access/actor";
import { listOrganizationCourseReportAssignments } from "@/server/organization/course-report-assignments";

export const dynamic = "force-dynamic";
export const metadata = { title: "تخصیص دوره به سازمان | دنا", robots: { index: false, follow: false } };

export default async function AdminOrganizationCourseAssignmentPage() {
  if (!process.env.DATABASE_URL || !process.env.BETTER_AUTH_SECRET || !process.env.BETTER_AUTH_URL) redirect("/login");
  const actor = await getServerAccessContext();
  if (!actor) redirect("/login");
  if (!actor.memberships.some((membership) => membership.role === "admin")) notFound();
  const records = await listOrganizationCourseReportAssignments(actor.userId);
  return <AdminShell active="organization-course-assignments" canHandleSupport={actor.memberships.some((membership) =>
    membership.role === "admin" && membership.canHandleTechnicalSupport)}>
    <main id="main-content" className="mx-auto max-w-5xl space-y-5 p-4 md:p-8">
      <h1 className="text-xl font-extrabold">تخصیص دوره به سازمان برای گزارش</h1>
      <p className="text-sm leading-7 text-dena-muted">تخصیص فقط عنوان دوره را به گزارش سازمان اضافه می‌کند؛ ثبت‌نام، خرید یا اجازهٔ مشاهدهٔ نمره ایجاد نمی‌کند.</p>
      <nav className="flex gap-4 text-sm font-bold text-dena-brand" aria-label="شناسه‌های تخصیص">
        <Link href="/admin/organizations">شناسه‌های سازمان</Link>
        <Link href="/admin/courses">شناسه‌های دوره</Link>
      </nav>
      <Card><OrganizationCourseAssignmentForm /></Card>
      <Card className="space-y-3">
        <h2 className="font-extrabold">۵۰ تخصیص اخیر</h2>
        {!records.length ? <p className="text-sm text-dena-muted">هنوز تخصیصی ثبت نشده است.</p> :
          <ul className="divide-y divide-dena-border">{records.map((record) => <li className="space-y-2 py-3" key={record.id}>
            <p className="font-bold">{record.organization_name} · {record.course_title}</p>
            {record.revoked ? <p className="text-sm">لغوشده</p> : <OrganizationCourseAssignmentForm assignmentId={record.id} />}
          </li>)}</ul>}
      </Card>
    </main>
  </AdminShell>;
}
