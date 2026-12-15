import Link from "next/link";
import { requireBenefactorAccess } from "../../server/benefactor/require-access";
import { getBenefactorLearning } from "../../server/benefactor/learning";
import { Card } from "../ui/card";
import { BenefactorPageHeader } from "./page-header";

const headings = {
  course: "گزارش دوره‌های آموزشی تحت حمایت",
  student: "گزارش عملکرد ناشناس دانش‌آموزان",
  growth: "پیشرفت آموزشی تحت حمایت",
};

const number = (value: number) => value.toLocaleString("fa-IR");

export async function BenefactorLearningReport({ view }: { view: keyof typeof headings }) {
  const { actor } = await requireBenefactorAccess();
  const courses = await getBenefactorLearning(actor.userId);
  const recipients = new Map<string, { courseCount: number; total: number; completed: number }>();
  for (const row of courses) {
    const current = recipients.get(row.recipient_id) ?? { courseCount: 0, total: 0, completed: 0 };
    current.courseCount++;
    current.total += row.total_videos;
    current.completed += row.completed_videos;
    recipients.set(row.recipient_id, current);
  }
  const total = courses.reduce((sum, row) => sum + row.total_videos, 0);
  const completed = courses.reduce((sum, row) => sum + row.completed_videos, 0);
  const tab = view === "course" ? "courses" : view === "growth" ? "growth" : "overview";
  const detail = (id: string) => <Link className="font-bold text-dena-brand hover:underline"
    href={`/benefactor/students/learning?recipient=${id}&tab=${tab}`}>
    دانش‌آموز <bdi>{id.slice(0, 8)}</bdi>
  </Link>;
  const columns = view === "course"
    ? ["شناسهٔ ناشناس", "دوره", "ویدئوهای تکمیل‌شده"]
    : ["شناسهٔ ناشناس", "دوره‌های تحت حمایت", "ویدئوهای تکمیل‌شده"];

  return <div>
    <BenefactorPageHeader title={headings[view]} section="گزارش‌ها" />
    <main id="main-content" className="min-w-0 space-y-5 p-4 md:p-8">
      <Link href="/benefactor/reports" className="text-sm font-bold text-dena-brand hover:underline">بازگشت به گزارش‌ها</Link>
      {view === "growth" && courses.length > 0 && <Card className="space-y-3">
        <h2 className="font-extrabold">خلاصهٔ فعلی تکمیل ویدئوها</h2>
        <p>{number(completed)} از {number(total)} ویدئو در ثبت‌نام‌های تحت حمایت تکمیل شده است.</p>
        <p className="text-sm text-dena-muted">این شاخص نمره یا تغییر رشد در طول زمان نیست. روند ارزیابی‌های ثبت‌شده در گزارش هر دانش‌آموز قابل مشاهده است.</p>
        {total > 0 && <progress className="w-full accent-dena-brand" aria-label="تکمیل ویدئوهای دوره‌های تحت حمایت" value={completed} max={total} />}
      </Card>}
      <Card className="min-w-0 overflow-x-auto">
        {!courses.length ? <p className="text-sm text-dena-muted">ثبت‌نام فعالی با حمایت تأییدشده برای نمایش گزارش وجود ندارد.</p> :
          <table className="w-full min-w-[22rem] text-right text-sm">
            <caption className="sr-only">{headings[view]}</caption>
            <thead className="bg-dena-bg text-dena-muted"><tr>
              {columns.map((label) => <th scope="col" key={label} className="px-4 py-3">{label}</th>)}
            </tr></thead>
            <tbody className="divide-y divide-dena-border">
              {view === "course" ? courses.map((row, index) => <tr key={index}>
                <th scope="row" className="px-4 py-3">{detail(row.recipient_id)}</th>
                <td className="px-4 py-3">{row.course_title}</td>
                <td className="px-4 py-3">{number(row.completed_videos)} از {number(row.total_videos)}</td>
              </tr>) : [...recipients.entries()].map(([id, row]) => <tr key={id}>
                <th scope="row" className="px-4 py-3">{detail(id)}</th>
                <td className="px-4 py-3">{number(row.courseCount)}</td>
                <td className="px-4 py-3">{number(row.completed)} از {number(row.total)}</td>
              </tr>)}
            </tbody>
          </table>}
      </Card>
    </main>
  </div>;
}
