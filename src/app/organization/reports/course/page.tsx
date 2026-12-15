import Link from "next/link";
import { Card } from "../../../../components/ui/card";
import { requireOrganizationAccess } from "../../../../server/organization/require-access";
import { getOrganizationAssignedCourseTitles } from "../../../../server/organization/course-report-assignments";

export const dynamic = "force-dynamic";
export const metadata = { title: "گزارش دوره | دنا", robots: { index: false, follow: false } };

export default async function OrganizationCourseReport() {
  const { actor } = await requireOrganizationAccess();
  const courses = await getOrganizationAssignedCourseTitles(actor.userId);
  return <main id="main-content" className="space-y-5 p-4 md:p-8">
    <Link href="/organization/reports" className="text-sm font-bold text-dena-brand hover:underline">بازگشت به گزارش‌ها</Link>
    <h1 className="text-2xl font-extrabold text-dena-deep">گزارش دوره‌های تخصیص‌یافته</h1>
    <Card className="space-y-3">
      <h2 className="font-extrabold">دوره‌های تخصیص‌یافتهٔ سازمان</h2>
      {!courses.length ? <p className="text-sm text-dena-muted">هنوز دوره‌ای برای گزارش به سازمان شما تخصیص نیافته است.</p> :
        <ul className="space-y-2">{courses.map(({ title }, index) => <li className="break-words rounded-lg bg-dena-bg px-4 py-2" key={index}>{title}</li>)}</ul>}
      <p className="text-sm leading-7 text-dena-muted">تا وقتی مجوز گزارش نمره برای گروه تأیید نشده، نمره‌ای نمایش داده نمی‌شود.</p>
    </Card>
  </main>;
}
