import { BenefactorLearningReport } from "../../../../components/benefactor/learning-report";

export const dynamic = "force-dynamic";
export const metadata = { title: "گزارش آموزشی خیر | دنا", robots: { index: false, follow: false } };

export default function ReportPage() {
  return <BenefactorLearningReport view="student" />;
}
