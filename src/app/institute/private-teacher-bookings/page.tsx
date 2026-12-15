import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { z } from "zod";
import { getServerAccessContext } from "@/server/access/actor";
import { cancelPrivateTeacher, getPrivateTeacherInstituteWorkspace, PrivateTeacherBookingError, schedulePrivateTeacher } from "@/server/institute/private-teacher-bookings";

export const dynamic = "force-dynamic";
export const metadata = { title: "نوبت‌های تدریس خصوصی | دنا", robots: { index: false, follow: false } };
const path = "/institute/private-teacher-bookings";
const date = new Intl.DateTimeFormat("fa-IR", { dateStyle: "long", timeStyle: "short", timeZone: "Asia/Tehran" });

async function instituteActor() {
  if (!process.env.DATABASE_URL || !process.env.BETTER_AUTH_SECRET || !process.env.BETTER_AUTH_URL) redirect("/login");
  const actor = await getServerAccessContext();
  if (!actor) redirect("/login");
  if (!actor.memberships.some((m) => m.role === "institute")) notFound();
  return actor;
}

async function changeBooking(form: FormData) {
  "use server";
  const actor = await instituteActor();
  let outcome = "saved";
  try {
    if (form.get("action") === "cancel") {
      const orderId = z.uuid().parse(form.get("orderId"));
      const bookingId = z.uuid().parse(form.get("bookingId"));
      await cancelPrivateTeacher(actor.userId, orderId, bookingId);
      outcome = "cancelled";
    } else {
      await schedulePrivateTeacher(actor.userId, { orderId: form.get("orderId"),
        affiliationId: form.get("affiliationId"), localTime: form.get("localTime"), durationMinutes: Number(form.get("durationMinutes")) });
    }
  } catch (error) {
    if (error instanceof PrivateTeacherBookingError) outcome = error.code;
    else if (error instanceof z.ZodError) outcome = "invalid";
    else throw error;
  }
  redirect(path + "?result=" + outcome);
}

const messages: Record<string, string> = {
  saved: "نوبت ثبت شد.", cancelled: "نوبت لغو شد.", unavailable: "این نوبت یا انتخاب در دسترس نیست.",
  busy: "درخواست نوبت دارد یا بازه با نوبت دیگری تداخل دارد.", invalid_time: "زمان آینده و معتبر به وقت تهران وارد کنید.",
  invalid: "معلم، زمان و مدت معتبر را وارد کنید.",
};

export default async function InstitutePrivateTeacherPage({ searchParams }: { searchParams: Promise<{ result?: string }> }) {
  const actor = await instituteActor();
  const { result } = await searchParams;
  const { orders, teachers } = await getPrivateTeacherInstituteWorkspace(actor.userId);
  return <main className="mx-auto max-w-5xl space-y-5 p-6" dir="rtl">
    <Link href="/institute/services" className="text-dena-brand">بازگشت به کاتالوگ خدمات</Link>
    <h1 className="text-xl font-extrabold">نوبت‌های تدریس خصوصی</h1>
    <p>فقط برای درخواست پرداخت‌شدهٔ همین مؤسسه و با رضایت لازم، یک معلم تأییدشده انتخاب کنید. ثبت نوبت بدون اتصال تصویری است.</p>
    {result && Object.hasOwn(messages, result) && <p role="status">{messages[result]}</p>}
    {!orders.length && <p>درخواست واجد شرایطِ تدریس خصوصی وجود ندارد.</p>}
    {orders.map((order) => {
      const ownTeachers = teachers.filter((t) => t.instituteId === order.instituteId);
      return <section key={order.id} className="space-y-3 rounded-xl border bg-white p-4" aria-label={order.serviceTitle}>
        <h2 className="font-bold">{order.serviceTitle}</h2>
        <p className="text-sm">درخواست {order.id} · {date.format(order.createdAt)}</p>
        <form action={changeBooking} className="flex flex-wrap items-end gap-3">
          <input type="hidden" name="orderId" value={order.id}/>
          {order.bookingId ? <>
            <p>{order.affiliationStatus === "approved" ? order.teacherName : "همکاری معلم دیگر تأییدشده نیست"} · {order.scheduledAt ? date.format(order.scheduledAt) : ""} · {order.durationMinutes === null ? "مدت ثبت نشده" : order.durationMinutes.toLocaleString("fa-IR") + " دقیقه"}</p>
            <input type="hidden" name="bookingId" value={order.bookingId}/>
            <button type="submit" name="action" value="cancel" className="rounded border px-3 py-2">لغو نوبت</button>
          </> : ownTeachers.length > 0 ? <>
            <div className="space-y-1"><label htmlFor={"teacher-" + order.id}>معلم</label>
              <select id={"teacher-" + order.id} name="affiliationId" className="block rounded border p-2" required defaultValue="">
                <option value="" disabled>انتخاب کنید</option>{ownTeachers.map((teacher) => <option key={teacher.id} value={teacher.id}>{teacher.displayName}</option>)}
              </select>
            </div>
            <div className="space-y-1"><label htmlFor={"local-time-" + order.id}>زمان تهران</label><input id={"local-time-" + order.id} type="datetime-local" name="localTime" required className="block rounded border p-2"/></div>
            <div className="space-y-1"><label htmlFor={"duration-" + order.id}>مدت (دقیقه)</label><input id={"duration-" + order.id} name="durationMinutes" type="number" min={1} max={100000} step={1} required className="block rounded border p-2"/></div>
            <button type="submit" className="rounded bg-dena-brand px-3 py-2 font-bold text-white">ثبت نوبت</button>
          </> : <p>معلم تأییدشده‌ای در فهرست این مؤسسه نیست.</p>}
        </form>
      </section>;
    })}
  </main>;
}
