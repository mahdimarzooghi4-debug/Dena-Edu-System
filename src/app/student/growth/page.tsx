import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { Card } from "../../../components/ui/card";
import { StudentShell } from "../../../components/student/student-shell";
import { getServerAccessContext } from "../../../server/access/actor";
import { getStudentAssessmentGrowth } from "../../../server/student/growth-trend";
import { getStudentProgressOverview } from "../../../server/student/progress-overview";
import { getStudentExamCatalog } from "../../../server/assessments/exam-management";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  title: "مسیر رشد | دنا",
  robots: { index: false, follow: false },
};

function percent(value: number) {
  return `${new Intl.NumberFormat("fa-IR", {
    maximumFractionDigits: 1,
  }).format(value)}٪`;
}

function date(value: string) {
  return new Intl.DateTimeFormat("fa-IR", { dateStyle: "medium" })
    .format(new Date(value));
}

function AssessmentTrend({
  title,
  points,
  comparison,
}: {
  title: string;
  points: Awaited<ReturnType<typeof getStudentAssessmentGrowth>>[number]["points"];
  comparison: Awaited<ReturnType<typeof getStudentAssessmentGrowth>>[number]["comparison"];
}) {
  const chartPoints = points.map((point, index) => {
    const x = points.length === 1 ? 320 : 44 +
      (index / (points.length - 1)) * 552;
    const y = 18 + ((100 - point.percentage) / 100) * 124;
    return { x, y, ...point };
  });
  const path = chartPoints.map((point) =>
    `${point.comparableToPrevious ? "L" : "M"} ${point.x} ${point.y}`,
  ).join(" ");
  const number = new Intl.NumberFormat("fa-IR", { maximumFractionDigits: 1 });
  const direction = comparison && (comparison.deltaPoints > 0 ? "افزایش" :
    comparison.deltaPoints < 0 ? "کاهش" : "بدون تغییر");
  const delta = comparison ? number.format(Math.abs(comparison.deltaPoints)) : "";

  return (
    <Card className="min-w-0 space-y-5 rounded-[22px] p-4 md:p-7">
      <div>
        <h3 className="text-lg font-extrabold leading-8">{title}</h3>
        {!comparison && (
          <p className="mt-1 text-sm leading-7 text-dena-muted">
            {points.length < 2
              ? "برای مقایسه هنوز دو تلاش قابل‌مقایسه ثبت نشده است."
              : "تلاش اول و آخر با سؤال‌های یکسان ثبت نشده‌اند یا مبنای مقایسه در دسترس نیست؛ نتیجه‌ها جداگانه نمایش داده می‌شوند."}
          </p>
        )}
      </div>

      {comparison && <dl className="grid gap-2 sm:grid-cols-3" aria-label="مقایسهٔ نتیجهٔ اول و آخر">
        {[
          ["تلاش اول", percent(comparison.before), date(points[0].submittedAt)],
          ["آخرین تلاش", percent(comparison.after), date(points[points.length - 1].submittedAt)],
          ["تغییر درصد پاسخ درست", direction + " · " + delta + " واحد درصد", "برای سؤال‌های یکسان"],
        ].map(([label, value, note]) => (
          <div className="min-w-0 rounded-xl bg-dena-bg px-4 py-3" key={label}>
            <dt className="text-sm text-dena-muted">{label}</dt>
            <dd className="mt-1 font-extrabold text-dena-deep">{value}</dd>
            <dd className="mt-1 text-xs text-dena-muted">{note}</dd>
          </div>
        ))}
      </dl>}
      <figure role="img" aria-label={`روند درصد پاسخ درست در ارزیابی ${title}`}>
        <svg viewBox="0 0 640 170" role="img" aria-hidden="true"
          className="h-auto w-full max-h-44">
          <line x1="44" y1="18" x2="596" y2="18"
            stroke="currentColor" opacity="0.14" />
          <line x1="44" y1="80" x2="596" y2="80"
            stroke="currentColor" opacity="0.14" />
          <line x1="44" y1="142" x2="596" y2="142"
            stroke="currentColor" opacity="0.14" />
          <text x="36" y="22" textAnchor="end" fontSize="12"
            fill="currentColor">۱۰۰٪</text>
          <text x="36" y="146" textAnchor="end" fontSize="12"
            fill="currentColor">۰٪</text>
          {path && <path d={path} fill="none" stroke="currentColor"
            className="text-dena-brand" strokeWidth="3" strokeLinecap="round"
            strokeLinejoin="round" />}
          {chartPoints.map((point) => (
            <circle key={point.attemptNumber} cx={point.x} cy={point.y} r="5"
              fill="currentColor" className="text-dena-brand">
              <title>{`تلاش ${point.attemptNumber}: ${percent(point.percentage)}`}</title>
            </circle>
          ))}
        </svg>
        <figcaption className="sr-only">
          درصد پاسخ درست به ترتیب شمارهٔ تلاش؛ خط فقط تلاش‌هایی با سؤال‌های یکسان را وصل می‌کند.
        </figcaption>
      </figure>

      <ol className="space-y-2" aria-label="جزئیات تلاش‌های ثبت‌شده">
        {points.map((point) => (
          <li key={point.attemptNumber}
            className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-dena-bg px-4 py-3 text-sm">
            <span className="font-bold">
              تلاش {point.attemptNumber.toLocaleString("fa-IR")} · {date(point.submittedAt)}
            </span>
            <span className="text-dena-deep">
              {point.correctCount.toLocaleString("fa-IR")} از {point.questionCount.toLocaleString("fa-IR")} پاسخ درست · {percent(point.percentage)}
            </span>
            <span className="text-xs text-dena-muted">
              {point.outcome === "completed" ? "ارزیابی تکمیل شد" : "نیاز به مرور"}
            </span>
          </li>
        ))}
      </ol>
    </Card>
  );
}

type ScheduledHistory = NonNullable<NonNullable<Awaited<ReturnType<typeof getStudentExamCatalog>>>["exams"][number]["ownScoreHistory"]>;
function ScheduledScoreHistory({ history }: { history: ScheduledHistory }) {
  const { points, deltaPoints } = history;
  const before = points[0];
  const after = points[points.length - 1];
  const number = new Intl.NumberFormat("fa-IR", { maximumFractionDigits: 1 });
  const direction = deltaPoints === null ? "" : deltaPoints > 0 ? "افزایش" :
    deltaPoints < 0 ? "کاهش" : "بدون تغییر";
  return (
    <section className="min-w-0 space-y-3" aria-label="روند امتیاز همین آزمون">
      {deltaPoints === null
        ? <p className="text-sm text-dena-muted">برای مقایسهٔ قبل و بعدِ این آزمون، نتیجهٔ قابل‌مقایسهٔ کافی ثبت نشده است.</p>
        : <p className="text-sm font-bold">
          {direction} · {number.format(Math.abs(deltaPoints))} واحد درصد · از {percent(before.percentage)} به {percent(after.percentage)}
        </p>}
      <ol className="space-y-3" aria-label="امتیازهای ثبت‌شده به ترتیب تلاش">
        {points.map((point) => (
          <li key={point.attemptNumber} className="min-w-0 space-y-1">
            <div className="flex flex-wrap justify-between gap-1 text-xs">
              <span>تلاش {number.format(point.attemptNumber)} · {date(point.submittedAt)}</span>
              <span>{number.format(point.earnedPoints)} از {number.format(point.totalPoints)} · {percent(point.percentage)}</span>
            </div>
            <div className="h-2 rounded-full bg-dena-lavender" aria-hidden="true">
              <div className="h-2 rounded-full bg-dena-brand" style={{ width: `${point.percentage}%` }} />
            </div>
          </li>
        ))}
      </ol>
      <p className="text-xs text-dena-muted">تلاش‌های ناتمام و پایان‌یافته با اتمام زمان در این نمودار نیستند. تغییر امتیاز، اثبات یادگیری نیست.</p>
    </section>
  );
}

export default async function StudentGrowthPage() {
  if (!process.env.DATABASE_URL || !process.env.BETTER_AUTH_SECRET ||
      !process.env.BETTER_AUTH_URL) redirect("/login");

  const actor = await getServerAccessContext();
  if (!actor) redirect("/login");
  if (!actor.memberships.some((entry) => entry.role === "student")) notFound();

  const [series, progress, examCatalog] = await Promise.all([
    getStudentAssessmentGrowth(actor.userId),
    getStudentProgressOverview(actor.userId),
    getStudentExamCatalog(actor.userId, { includeOwnScoreHistory: true }),
  ]);
  const completedExams = (examCatalog?.exams ?? []).filter((exam) =>
    exam.ownScoreHistory || (exam.latestAttemptId &&
      (exam.attemptStatus === "submitted" || exam.attemptStatus === "expired")));
  return (
    <StudentShell active="growth" title="مسیر رشد">
      <div className="space-y-6">
        <section className="rounded-[22px] bg-dena-lavender px-6 py-7 md:px-8">
          <p className="text-sm font-bold text-dena-brand">روند ارزیابی‌های خودت</p>
          <h2 className="mt-2 text-2xl font-extrabold text-dena-deep md:text-3xl">
            مسیر یادگیری، به تفکیک ارزیابی
          </h2>
          <p className="mt-2 max-w-3xl text-sm leading-8 text-dena-muted">
            درصد پاسخ درست از تلاش‌های ثبت‌شدهٔ خودت محاسبه می‌شود و فقط در
            همان ارزیابی و برای مجموعهٔ سؤال‌های یکسان مقایسه می‌شود. بهتر یا
            بدتر شدن پاسخ‌ها به‌تنهایی اثبات رشد یادگیری یا نمرهٔ رسمی نیست.
          </p>
        </section>

        <section className="space-y-4" aria-labelledby="student-growth-courses">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <h2 id="student-growth-courses" className="text-xl font-extrabold text-dena-deep">پیشرفت دوره‌های من</h2>
              <p className="mt-1 text-sm text-dena-muted">تکمیل جلسه‌ها به انتخاب خودت ثبت می‌شود.</p>
            </div>
            <span className="text-xs text-dena-muted">{progress.courses.length.toLocaleString("fa-IR")} دوره در فهرست اخیر</span>
          </div>
          {progress.courses.length === 0 ? (
            <Card className="rounded-[22px] p-5 text-sm leading-7 text-dena-muted">
              هنوز دورهٔ فعال و محتوای آماده‌ای برای نمایش در مسیر رشد وجود ندارد.
            </Card>
          ) : (
            <div className="grid gap-4 md:grid-cols-2">
              {progress.courses.slice(0, 4).map((course) => {
                const percent = course.readyVideos
                  ? Math.round(course.markedVideos / course.readyVideos * 100) : 0;
                return <Card key={course.courseId} className="space-y-4 rounded-[22px] p-5">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <h3 className="min-w-0 break-words font-extrabold text-dena-deep">{course.title}</h3>
                    <span className="text-sm font-bold text-dena-brand">{percent.toLocaleString("fa-IR")}٪</span>
                  </div>
                  <div className="h-2 overflow-hidden rounded-full bg-dena-lavender" role="progressbar"
                    aria-label={`درصد جلسه‌های تکمیل‌شده به انتخاب خودت در ${course.title}`}
                    aria-valuemin={0} aria-valuemax={100} aria-valuenow={percent}>
                    <div className="h-full rounded-full bg-dena-mint" style={{ width: `${percent}%` }} />
                  </div>
                  <p className="text-xs leading-6 text-dena-muted">
                    {course.markedVideos.toLocaleString("fa-IR")} از {course.readyVideos.toLocaleString("fa-IR")} جلسه به‌صورت خوداظهاری تکمیل‌شده علامت خورده است.
                  </p>
                  <Link href={`/student/courses/${course.courseId}`} className="text-sm font-bold text-dena-brand hover:underline">
                    مشاهده دوره
                  </Link>
                </Card>;
              })}
            </div>
          )}
          <p className="text-xs leading-6 text-dena-muted">
            حداکثر چهار دوره از فهرست ۲۰ دورهٔ اخیر دارای دسترسی فعلی نمایش داده می‌شود. علامت تکمیل فقط انتخاب خود دانش‌آموز است و زمان تماشا، یادگیری یا نمرهٔ رسمی را اثبات نمی‌کند.
          </p>
        </section>

        {completedExams.length > 0 && (
          <section aria-labelledby="student-growth-exams" className="space-y-4">
            <h2 id="student-growth-exams" className="text-xl font-extrabold text-dena-deep">نتایج آزمون‌های برنامه‌ریزی‌شده</h2>
            <p className="text-sm text-dena-muted">حداکثر چهار آزمونِ قابل دسترسی، جدا از ارزیابی یادگیری. فقط تلاش‌های ثبت‌شدهٔ همان آزمون با امتیاز کل یکسان مقایسه می‌شوند.</p>
            <div className="grid gap-4 md:grid-cols-2">
              {completedExams.slice(0, 4).map((exam) => (
                <Card key={exam.id} className="min-w-0 space-y-3 break-words rounded-[22px] p-5">
                  <h3 className="font-extrabold text-dena-deep">{exam.title}</h3>
                  {exam.ownScoreHistory && <ScheduledScoreHistory history={exam.ownScoreHistory} />}
                  {exam.latestAttemptId && exam.attemptStatus !== "in_progress" && <>
                    <p className="text-sm text-dena-muted">{exam.attemptStatus === "expired" ? "زمان آخرین تلاش پایان یافت" : "آخرین نتیجهٔ ثبت‌شده"}
                      {exam.earnedPoints !== null && exam.totalPoints !== null && <> · {exam.earnedPoints.toLocaleString("fa-IR")} از {exam.totalPoints.toLocaleString("fa-IR")} امتیاز</>}
                    </p>
                    <Link href={`/student/exams/${encodeURIComponent(exam.id)}/attempt/${encodeURIComponent(exam.latestAttemptId)}`} className="text-sm font-bold text-dena-brand hover:underline">مشاهده نتیجهٔ آزمون</Link>
                  </>}
                </Card>
              ))}
            </div>
          </section>
        )}

        {series.length === 0 ? (
          <Card className="space-y-3 rounded-[22px] p-6 md:p-8">
            <h2 className="text-lg font-extrabold">هنوز تلاش ثبت‌شده‌ای برای نمایش نیست</h2>
            <p className="text-sm leading-8 text-dena-muted">
              فقط تلاش‌های ارسال‌شده برای ارزیابی‌های تأییدشدهٔ دوره‌های فعلیِ قابل‌دسترسی نمایش داده می‌شوند.
            </p>
          </Card>
        ) : (
          <section aria-label="روندهای ارزیابی" className="space-y-5">
            {series.map((item) => (
              <div key={item.assessmentId} className="space-y-3">
                <p className="text-sm font-bold text-dena-muted">دوره: {item.courseTitle}</p>
                <AssessmentTrend title={item.assessmentTitle} points={item.points} comparison={item.comparison} />
              </div>
            ))}
            <p className="text-xs leading-7 text-dena-muted">
              این نما حداکثر ۲۰ دورهٔ دارای دسترسی فعلی و ۱۰۰ تلاش ثبت‌شدهٔ اخیر را بررسی می‌کند؛ تلاش‌های در حال انجام و ارزیابی‌های تأییدنشده در آن نیستند.
            </p>
          </section>
        )}
      </div>
    </StudentShell>
  );
}
