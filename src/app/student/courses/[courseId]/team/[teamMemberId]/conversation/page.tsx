import Link from "next/link";
import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { z } from "zod";
import { Card } from "@/components/ui/card";
import { CourseConversationComposer } from "@/components/student/course-conversation-composer";
import { StudentShell } from "@/components/student/student-shell";
import { getServerAccessContext } from "@/server/access/actor";
import { getStudentCourseConversation, getStudentCourseConversationCourseTitle } from "@/server/student/course-conversation";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  title: "گفت‌وگوی دوره | دنا",
  robots: { index: false, follow: false },
};

function roleLabel(role: "teacher" | "academic_supporter" | "counselor") {
  if (role === "teacher") return "مدرس";
  if (role === "academic_supporter") return "پشتیبان تحصیلی";
  return "مشاور";
}

export default async function CourseConversationPage({
  params,
}: {
  params: Promise<{ courseId: string; teamMemberId: string }>;
}) {
  if (!process.env.DATABASE_URL || !process.env.BETTER_AUTH_SECRET ||
      !process.env.BETTER_AUTH_URL) redirect("/login");

  const actor = await getServerAccessContext();
  if (!actor) redirect("/login");
  if (!actor.memberships.some((entry) => entry.role === "student")) notFound();

  const { courseId, teamMemberId } = await params;
  if (!z.uuid().safeParse(courseId).success ||
      !z.uuid().safeParse(teamMemberId).success) notFound();

  const [conversation, courseTitle] = await Promise.all([
    getStudentCourseConversation(actor.userId, courseId, teamMemberId),
    getStudentCourseConversationCourseTitle(actor.userId, courseId),
  ]);
  if (!conversation || courseTitle === null) notFound();

  const label = roleLabel(conversation.member.role);

  return (
    <StudentShell active="courses" title="گفت‌وگوی دوره">
      <div className="space-y-6">
        <nav aria-label="بازگشت به تیم آموزشی" className="flex flex-wrap gap-3">
        <Link
          href={`/student/courses/${courseId}/team/${teamMemberId}`}
          className="text-sm font-bold text-dena-brand hover:underline"
        >
          بازگشت به {label}
        </Link>

        <Link href={`/student/courses/${courseId}/conversations`} className="block text-sm font-bold text-dena-brand hover:underline">همه گفت‌وگوهای همین دوره</Link>
        </nav>
        <Card className="min-w-0 break-words rounded-[22px] p-4 md:p-7">
          <p className="text-xs font-bold text-dena-brand">{label}</p>
          <h2 className="mt-1 text-xl font-extrabold">
            {conversation.member.name}
          </h2>
          <p className="mt-2 text-sm font-bold">{courseTitle}</p>
          <p className="mt-2 text-xs leading-6 text-dena-muted">
            این گفت‌وگو فقط برای ارتباط آموزشی در چارچوب همین دوره است. حداکثر ۱۰۰ پیام اخیر نمایش داده می‌شود.
          </p>
        </Card>

        <Card className="rounded-[22px] p-4 md:p-6">
          <section
            aria-label="پیام‌های گفت‌وگو"
            className="flex min-h-[280px] min-w-0 flex-col gap-4"
          >
            {conversation.messages.length === 0 ? (
              <div className="m-auto max-w-sm text-center">
                <p className="font-bold">هنوز پیامی در این گفت‌وگو نیست.</p>
                <p className="mt-2 text-sm leading-7 text-dena-muted">
                  اولین پیام را می‌توانی از همین صفحه ارسال کنی.
                </p>
              </div>
            ) : (
              conversation.messages.map((message) => (
                <article
                  key={message.id}
                  className={
                     "min-w-0 max-w-[90%] break-words rounded-2xl px-4 py-3 text-sm leading-7 sm:max-w-[85%] " +
                    (message.sender === "student"
                      ? "self-start bg-dena-brand text-white"
                      : "self-end border border-dena-border bg-dena-bg text-dena-ink")
                  }
                >
                  <p className="text-xs font-bold">{message.sender === "student" ? "شما" : conversation.member.name}</p>
                  <p className="mt-1 whitespace-pre-wrap break-words">{message.body}</p>
                  <time
                    dateTime={message.createdAt.toISOString()}
                    className={
                      "mt-2 block text-[11px] " +
                      (message.sender === "student"
                        ? "text-white/75"
                        : "text-dena-muted")
                    }
                  >
                    {message.createdAt.toLocaleString("fa-IR", { timeZone: "Asia/Tehran" })}
                  </time>
                </article>
              ))
            )}
          </section>

          <div className="mt-5 border-t border-dena-border pt-5">
            <CourseConversationComposer
              courseId={courseId}
              teamMemberId={teamMemberId}
            />
          </div>
        </Card>
      </div>
    </StudentShell>
  );
}
