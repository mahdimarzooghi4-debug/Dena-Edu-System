"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { SignOutButton } from "../auth/sign-out-button";
import type { ReactNode } from "react";

const links = [
  ["/organization", "داشبورد"], ["/organization/students", "دانش‌آموزان"],
  ["/organization/growth", "رشد و پیشرفت"], ["/organization/reports", "گزارش‌ها"],
  ["/organization/notifications", "اعلان‌ها"], ["/organization/support", "پشتیبانی آنلاین"],
  ["/organization/access", "محدودهٔ دسترسی"],
  ["/organization/profile", "پروفایل سازمان"],
];

export function OrganizationShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  function navigation(mobile = false) {
    return <nav aria-label={mobile ? "منوی موبایل سازمان" : "منوی سازمان"}><ul className="space-y-1">
      {links.map(([href, label]) => {
        const active = href === "/organization" ? pathname === href : pathname === href || pathname.startsWith(href + "/");
        return <li key={href}><Link href={href} aria-current={active ? "page" : undefined}
          className={`flex min-h-11 items-center rounded-lg px-4 text-sm ${active ? "bg-[#382973] font-bold text-[#b08cff]" : "text-[#e5e1ed] hover:bg-[#382973]"}`}>{label}</Link></li>;
      })}
    </ul></nav>;
  }
  return <div dir="rtl" className="min-h-screen min-w-0 bg-dena-bg lg:flex">
    <aside className="sticky top-0 hidden h-dvh w-[248px] shrink-0 flex-col bg-[#1e1145] p-6 text-white lg:flex">
      <Link href="/organization" className="mb-7 shrink-0 text-lg font-extrabold">سامانهٔ دنا <span className="block text-xs font-normal text-[#b08cff]">پنل سازمان</span></Link>
      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain">{navigation()}</div>
      <div className="mt-4 shrink-0 space-y-2 border-t border-white/15 pt-4">
        <Link href="/account" className="block rounded-lg px-4 py-2 text-sm text-white">حساب من</Link>
        <SignOutButton appearance="sidebar" />
      </div>
    </aside>
    <div className="min-w-0 flex-1">
      <header className="border-b border-dena-border bg-white px-5 py-3 lg:hidden">
        <Link href="/organization" className="font-extrabold text-dena-brand">دنا · پنل سازمان</Link>
        <details key={pathname} className="mt-3 rounded-lg bg-[#1e1145] p-3 text-white">
          <summary className="cursor-pointer text-sm font-bold">بخش‌های پنل</summary>
          <div className="mt-3 max-h-[60dvh] overflow-y-auto overscroll-contain">{navigation(true)}<Link href="/account" className="block px-4 py-2 text-sm text-white">حساب من</Link><SignOutButton appearance="sidebar" /></div>
        </details>
      </header>
      {children}
    </div>
  </div>;
}
