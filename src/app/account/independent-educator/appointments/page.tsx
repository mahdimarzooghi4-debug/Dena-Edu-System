import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { getServerAccessContext } from "@/server/access/actor";
import { getPrivateTeacherAppointments } from "@/server/institute/private-teacher-bookings";

export const dynamic = "force-dynamic";
export const metadata = { title: "برنامهٔ تدریس خصوصی من | دنا", robots: { index: false, follow: false } };
const date = new Intl.DateTimeFormat("fa-IR", { dateStyle: "long", timeStyle: "short", timeZone: "Asia/Tehran" });

export default async function TeacherAppointmentsPage() {
  if (!process.env.DATABASE_URL || !process.env.BETTER_AUTH_SECRET || !process.env.BETTER_AUTH_URL) redirect("/login");
  const actor = await getServerAccessContext();
  if (!actor) redirect("/login");
  if (!actor.memberships.some((m) => m.role === "student")) notFound();
  const records = await getPrivateTeacherAppointments(actor.userId);
  return <main className="mx-auto max-w-3xl space-y-5 p-6" dir="rtl">
    <Link href="/account/independent-educator" className="text-dena-brand">بازگشت به همکاری با مؤسسه‌ها</Link>
    <h1 className="text-xl font-extrabold">برنامهٔ تدریس خصوصی من</h1>
    <p>نوبت‌های آتی که مؤسسه به شما سپرده است. این صفحه مجوز تماس تصویری نمی‌دهد.</p>
    {!records.length ? <p>نوبت فعالی به شما سپرده نشده است.</p> : <ul className="space-y-3">
      {records.map((item) => <li key={item.id} className="rounded-xl border bg-white p-4">
        <p className="font-bold">{item.serviceTitle}</p><time dateTime={item.scheduledAt.toISOString()}>{date.format(item.scheduledAt)}</time><p>{item.durationMinutes === null ? "مدت ثبت نشده" : "مدت: " + item.durationMinutes.toLocaleString("fa-IR") + " دقیقه"}</p>
      </li>)}
    </ul>}
  </main>;
}
