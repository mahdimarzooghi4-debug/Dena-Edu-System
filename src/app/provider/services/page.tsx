import Link from "next/link";
import { notFound } from "next/navigation";
import { z } from "zod";
import { Card } from "../../../components/ui/card";
import { requireProviderAccess } from "../../../server/provider/require-access";
import { getProviderApprovedInstitutes } from "../../../server/provider/collaborations";
import { getProviderContact } from "../../../server/provider/contact-profile";
import { getProviderDashboardCourses } from "../../../server/provider/dashboard";
import { providerCategoryLabels } from "../../../lib/provider-profile";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const metadata = { title: "خدمات و دامنهٔ مجاز | دنا", robots: { index: false, follow: false } };
export default async function ProviderServicesPage({ searchParams }: { searchParams: Promise<{ before?: string }> }) {
  const { actor, providerIds } = await requireProviderAccess();
  const { before } = await searchParams;
  if (before !== undefined && !z.uuid().safeParse(before).success) notFound();
  const [approved, profiles, courseData] = await Promise.all([
    getProviderApprovedInstitutes(actor.userId, before), Promise.all(providerIds.map((id) => getProviderContact(actor.userId,id))),
    getProviderDashboardCourses(providerIds),
  ]);
  const categories = [...new Set(profiles.flatMap((profile) => profile?.categories ?? []))];
  return <main id="main-content" className="mx-auto min-h-screen min-w-0 w-full max-w-7xl space-y-5 px-4 py-6 md:px-7 md:py-8">
    <header className="min-w-0 space-y-3 break-words rounded-xl border border-dena-border bg-white p-5 md:p-6"><p className="text-xs text-dena-muted">ارائه‌دهنده / دامنهٔ فعالیت</p><h1 className="text-2xl font-extrabold text-dena-deep">خدمات و دامنهٔ مجاز</h1><p className="text-sm leading-7 text-dena-muted">وضعیت ثبت‌شدهٔ همکاری با مؤسسه‌ها و نظارت مستقل هر دوره.</p></header>
    <div className="grid items-start gap-5 lg:grid-cols-2">
      <Card className="space-y-4 rounded-xl p-5"><h2 className="font-extrabold">مؤسسه‌های ناظر تأییدشده</h2>
        {approved.institutes.length ? <ul className="space-y-3">{approved.institutes.map((item) => <li key={item.id} className="rounded-lg bg-dena-bg p-4"><p className="text-sm font-bold">{item.institute_name}</p><Link href={`/provider/collaborations/${item.id}`} className="mt-2 inline-block text-xs font-bold text-dena-brand">جزئیات تأیید همکاری</Link></li>)}</ul> : <p className="text-sm leading-7 text-dena-muted">{before ? "در این صفحه همکاری تأییدشده‌ای وجود ندارد." : "هنوز همکاری تأییدشده‌ای ندارید."}</p>}
        <nav className="flex flex-wrap gap-3 text-sm font-bold text-dena-brand" aria-label="صفحه‌بندی همکاری‌های تأییدشده">
          {approved.next && <Link href={`/provider/services?before=${approved.next}`}>همکاری‌های تأییدشدهٔ قدیمی‌تر</Link>}
          {before && <Link href="/provider/services">بازگشت به نخستین صفحه</Link>}
        </nav>
        <Link href="/provider/collaborations" className="inline-block text-sm font-bold text-dena-brand">مدیریت مؤسسهٔ ناظر</Link>
      </Card>
      <Card className="space-y-4 rounded-xl p-5"><h2 className="font-extrabold">دسته‌های خدمات درخواستی</h2><div className="flex flex-wrap gap-2">{categories.map((key) => <span key={key} className="rounded-md bg-dena-lavender px-3 py-2 text-xs font-bold text-dena-brand">{providerCategoryLabels[key as keyof typeof providerCategoryLabels] ?? key}</span>)}</div>
        {!categories.length && <p className="text-sm text-dena-muted">دسته‌ای در پروفایل انتخاب نشده است.</p>}
        <p className="text-xs leading-7 text-dena-muted">این دسته‌ها انتخاب‌های پروفایل هستند؛ تأیید همکاری، مجوز خودکار ارائهٔ این خدمات نیست.</p><Link href="/provider/profile" className="inline-block text-sm font-bold text-dena-brand">ویرایش پروفایل</Link>
      </Card>
    </div>
    <Card className="space-y-4 rounded-xl p-5"><h2 className="font-extrabold">وضعیت دوره‌ها در محدودهٔ نظارت</h2>
      {!courseData.courses.length ? <p className="text-sm text-dena-muted">دوره‌ای با درخواست نظارت ثبت‌شده وجود ندارد.</p> : <ul className="space-y-3">{courseData.courses.map((course) => <li key={course.courseId} className="flex flex-wrap items-center justify-between gap-3 rounded-lg bg-dena-bg p-4"><div><h3 className="text-sm font-bold">{course.title}</h3><p className="mt-1 text-xs text-dena-muted">{course.instituteName} · {course.supervisionStatus === "approved" ? "نظارت این دوره تأییدشده" : course.supervisionStatus === "requested" ? "در انتظار نظارت" : "نظارت لغوشده"}</p></div><Link href={`/provider/courses/${course.courseId}`} className="text-xs font-bold text-dena-brand">جزئیات دوره</Link></li>)}</ul>}
      {courseData.hasMore && <p className="text-xs text-dena-muted">این بخش ۲۰ دورهٔ اخیر را نمایش می‌دهد.</p>}
      <Link href="/provider/courses" className="inline-block text-sm font-bold text-dena-brand">فهرست و صفحه‌بندی همهٔ دوره‌ها</Link>
    </Card>
  </main>;
}
