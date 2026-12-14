import Link from "next/link";
import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { Card } from "../../../components/ui/card";
import { IndependentEducatorWorkspace } from "../../../components/account/independent-educator-workspace";
import { getServerAccessContext } from "../../../server/access/actor";
import { getIndependentEducatorWorkspace } from "../../../server/independent-educators/affiliations";
import { getIndependentEducatorCourses } from "../../../server/independent-educators/course-workflow";

import { counselingCasesEnabled } from "@/server/institute/counseling-cases";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  title: "همکاری با مؤسسه‌ها | دنا", robots: { index: false, follow: false },
};

export default async function IndependentEducatorPage() {
  if (!process.env.DATABASE_URL || !process.env.BETTER_AUTH_SECRET ||
      !process.env.BETTER_AUTH_URL) redirect("/login");
  const actor = await getServerAccessContext();
  if (!actor) redirect("/login");
  if (!actor.memberships.some((item) => item.role === "student")) {
    notFound();
  }
  const [data, courses] = await Promise.all([
    getIndependentEducatorWorkspace(actor.userId),
    getIndependentEducatorCourses(actor.userId),
  ]);
  return (
    <main id="main-content" className="mx-auto min-h-screen min-w-0 w-full max-w-4xl space-y-6 px-4 py-6 md:px-7 md:py-8">
      <Link href="/account" className="inline-flex text-sm font-bold text-dena-brand hover:underline">بازگشت به حساب من</Link>
      <Link href="/account/independent-educator/appointments" className="text-sm font-bold text-dena-brand hover:underline">برنامهٔ تدریس خصوصی من</Link>
      {counselingCasesEnabled() && <Link href="/account/independent-educator/counseling-cases" className="text-sm font-bold text-dena-brand hover:underline">پرونده‌های مشاورهٔ من</Link>}
      <header className="rounded-xl border border-dena-border bg-white px-5 py-6 md:px-8">
        <p className="text-sm font-bold text-dena-brand">مسیر همکاری مستقل</p>
        <h1 className="mt-2 text-2xl font-extrabold text-dena-deep">
          همکاری با مؤسسه‌های تأییدشده
        </h1>
        <p className="mt-2 text-sm leading-8 text-dena-muted">
          اگر مجوز مستقل ندارید، می‌توانید با نام خودتان برای همکاری زیر نظر یک یا چند مؤسسه درخواست بدهید.
          پذیرش همکاری اجازهٔ ثبت پیش‌نویس می‌دهد؛ هر دوره برای نظارت و انتشار بررسی جداگانه می‌شود.
        </p>
      </header>
      <Card className="min-w-0 rounded-xl p-3 md:p-6">
        <IndependentEducatorWorkspace
          institutes={data.institutes}
          initialDisplayName={data.profile?.displayName ?? ""}
          initialAffiliations={data.affiliations.map((item) => ({
            ...item, createdAt: item.createdAt.toISOString(),
            updatedAt: item.updatedAt.toISOString(),
          }))}
          initialCourses={courses}
        />
      </Card>
    </main>
  );
}
