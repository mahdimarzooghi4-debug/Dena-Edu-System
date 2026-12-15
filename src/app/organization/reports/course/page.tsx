import { getOrganizationGradeFixtureReport } from "@/server/organization/grade-report";
import { organizationGradePilotEnabled } from "@/server/organization/grade-report-pilot";
import Link from "next/link";
import { Card } from "../../../../components/ui/card";
import { requireOrganizationAccess } from "../../../../server/organization/require-access";
import { getOrganizationAssignedCourseTitles } from "../../../../server/organization/course-report-assignments";

export const dynamic = "force-dynamic";
export const metadata = { title: "گزارش دوره | دنا", robots: { index: false, follow: false } };

export default async function OrganizationCourseReport() {
  const { actor } = await requireOrganizationAccess();
  const courses = await getOrganizationAssignedCourseTitles(actor.userId);
  const grades = await getOrganizationGradeFixtureReport(actor.userId);
  return <main id="main-content" className="space-y-5 p-4 md:p-8">
    <Link href="/organization/reports" className="text-sm font-bold text-dena-brand hover:underline">بازگشت به گزارش‌ها</Link>
    <h1 className="text-2xl font-extrabold text-dena-deep">گزارش دوره‌های تخصیص‌یافته</h1>
    <Card className="space-y-3">
      <h2 className="font-extrabold">دوره‌های تخصیص‌یافتهٔ سازمان</h2>
      {!courses.length ? <p className="text-sm text-dena-muted">هنوز دوره‌ای برای گزارش به سازمان شما تخصیص نیافته است.</p> :
        <ul className="space-y-2">{courses.map(({ title }, index) => <li className="break-words rounded-lg bg-dena-bg px-4 py-2" key={index}>{title}</li>)}</ul>}
      <p className="text-sm leading-7 text-dena-muted">نمایش نمره در نسخهٔ عملیاتی فعال نیست.</p>
    </Card>
    {organizationGradePilotEnabled() && <Card className="min-w-0 space-y-3">
      <h2 id="organization-exam-results" className="font-extrabold">نتیجهٔ ثبت‌شدهٔ آزمون‌ها · فقط دادهٔ آزمایشی</h2>
      {!grades.length ? <p className="text-sm text-dena-muted">نتیجهٔ آزمایشی واجد شرایطی ثبت نشده است.</p> :
        <div role="region" aria-labelledby="organization-exam-results" tabIndex={0}
          className="max-w-full overflow-x-auto rounded-lg focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-dena-brand">
        <table className="w-full min-w-[32rem] text-right text-sm">
          <caption className="sr-only">نتیجهٔ ثبت‌شدهٔ آزمون‌ها</caption>
          <thead><tr>{["سازمان", "دوره", "آزمون", "دانش‌آموز", "نمره"].map((item) =>
            <th className="px-3 py-2" key={item} scope="col">{item}</th>)}</tr></thead>
          <tbody>{grades.map((grade, index) => <tr key={index} className="border-t border-dena-border">
            <td className="px-3 py-2">{grade.organization_name}</td>
            <td className="px-3 py-2">{grade.course_title}</td>
            <td className="px-3 py-2">{grade.exam_title}</td>
            <td className="px-3 py-2">{grade.first_name} {grade.last_name}</td>
            <td className="px-3 py-2">{grade.earned_points.toLocaleString("fa-IR")} از {grade.total_points.toLocaleString("fa-IR")}</td>
          </tr>)}</tbody>
        </table></div>}
    </Card>}
  </main>;
}
