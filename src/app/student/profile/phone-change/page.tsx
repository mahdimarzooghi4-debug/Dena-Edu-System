import Link from "next/link";
import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { StudentShell } from "@/components/student/student-shell";
import { StudentPhoneChangeForm } from "@/components/student/phone-change-form";
import { getServerAccessContext } from "@/server/access/actor";
import { getStudentProfile } from "@/server/student/profile";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "تغییر شماره همراه | دنا", robots: { index: false, follow: false } };

export default async function StudentPhoneChangePage() {
  if (!process.env.DATABASE_URL || !process.env.BETTER_AUTH_SECRET || !process.env.BETTER_AUTH_URL) redirect("/login");
  const actor = await getServerAccessContext();
  if (!actor) redirect("/login");
  if (!actor.memberships.some((membership) => membership.role === "student")) notFound();
  const profile = await getStudentProfile(actor.userId);
  if (!profile) notFound();
  if (!profile.phoneNumber || !profile.phoneNumberVerified) redirect("/student/profile");
  return <StudentShell active="account" title="تغییر شماره همراه">
    <div className="mx-auto max-w-2xl space-y-5">
      <Link href="/student/profile" className="text-sm font-bold text-dena-brand hover:underline">بازگشت به پروفایل</Link>
      <div className="rounded-[22px] border border-dena-border bg-white p-4 md:p-6">
        <h2 className="mb-2 text-xl font-extrabold text-dena-deep">تغییر شماره همراه حساب</h2>
        <StudentPhoneChangeForm />
      </div>
    </div>
  </StudentShell>;
}
