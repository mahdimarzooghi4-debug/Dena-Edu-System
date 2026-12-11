import Link from "next/link";
import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { z } from "zod";
import { Card } from "@/components/ui/card";
import { StudentShell } from "@/components/student/student-shell";
import { VideoProgress } from "@/components/student/video-progress";
import { StudentCoursePractice } from "@/components/student/course-practice";
import { getServerAccessContext } from "@/server/access/actor";
import { hasStudentEntitlement } from "@/server/student/entitlement";
import { configuredPrivateMediaOrigin } from "@/server/student/private-media";
import { getStudentVideoProgress } from "@/server/student/video-progress";
import { getStudentPractice } from "@/server/student/course-practice";
import { getStudentCourseDetail } from "@/server/student/course-detail";
import { getStudentCourseTeam } from "@/server/student/course-team";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  title: "مشاهده جلسه آموزشی | دنا",
  robots: { index: false, follow: false },
};

export default async function CourseWatchPage({
  params,
  searchParams,
}: { params: Promise<{ courseId: string }>; searchParams: Promise<{ video?: string | string[] }> }) {
  if (!process.env.DATABASE_URL || !process.env.BETTER_AUTH_SECRET ||
      !process.env.BETTER_AUTH_URL) redirect("/login");
  const actor = await getServerAccessContext();
  if (!actor) redirect("/login");
  if (!actor.memberships.some((membership) => membership.role === "student")) notFound();

  const [{ courseId }, { video: initialVideoId }] = await Promise.all([params, searchParams]);
  if (!z.uuid().safeParse(courseId).success ||
      !await hasStudentEntitlement(actor.userId, courseId)) notFound();

  const detail = await getStudentCourseDetail(actor.userId, courseId);
  if (!detail || detail.enrollmentStatus !== "active") notFound();
  const enabled = Boolean(configuredPrivateMediaOrigin());
  const [videos, team, practice] = await Promise.all([
    enabled ? getStudentVideoProgress(actor.userId, courseId) : Promise.resolve([]),
    getStudentCourseTeam(actor.userId, courseId),
    getStudentPractice(actor.userId, courseId),
  ]);
  if (!team || !await hasStudentEntitlement(actor.userId, courseId)) notFound();
  const teacherName = team.filter((member) => member.role === "teacher").map((member) => member.name).join("، ") || null;
  const providerName = detail.providerName ?? detail.independentEducatorName ?? detail.responsibleInstituteName;

  return (
    <StudentShell active="courses" title="مشاهده جلسه آموزشی">
      <div className="space-y-4">
        <Link href={`/student/courses/${courseId}`}
          className="text-sm font-bold text-dena-brand hover:underline">
          بازگشت به جزئیات دوره
        </Link>
        {!enabled && (
          <Card role="status" className="rounded-xl bg-dena-bg p-4 text-sm leading-7 text-dena-muted">
            پخش محتوای خصوصی در این محیط هنوز فعال نشده است؛ پس از آماده‌شدن مجوز پخش، جلسه‌ها در فهرست این صفحه نمایش داده می‌شوند.
          </Card>
        )}
        {enabled && <VideoProgress courseId={courseId}
          key={courseId + ":" + (typeof initialVideoId === "string" ? initialVideoId : "")}
          initialVideoId={typeof initialVideoId === "string" ? initialVideoId : undefined}
          courseTitle={detail.title} providerName={providerName} teacherName={teacherName} videos={videos} />}
        {practice && (
          <StudentCoursePractice courseId={courseId} question={{
            ...practice,
            attempt: practice.attempt
              ? { ...practice.attempt, submittedAt: practice.attempt.submittedAt.toISOString() }
              : null,
          }} />
        )}
        <p className="text-xs leading-7 text-dena-muted">
          دسترسی به هر ویدئو در هر درخواست دوباره با نشست دانش‌آموز، ثبت‌نام فعال و وضعیت نظارت همان دوره بررسی می‌شود. اشتراک‌گذاری نشانی این صفحه مجوز دسترسی ایجاد نمی‌کند. امکان ذخیره‌سازی یا ضبط محتوای قابل پخش در دستگاه کاربر را نمی‌توان به‌طور قطعی از طریق کنترل دسترسی وب جلوگیری کرد.
        </p>
      </div>
    </StudentShell>
  );
}
