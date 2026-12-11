import Image from "next/image";
import Link from "next/link";
import type { ReactNode } from "react";
import { InstallStudentApp } from "./install-app";

type StudentSection =
  | "home"
  | "aiTutor"
  | "services"
  | "courses"
  | "assessments"
  | "growth"
  | "elite"
  | "account"
  | "notifications"
  | "support";

type Props = {
  active: StudentSection;
  title: string;
  children: ReactNode;
  demo?: boolean | "session";
  mobileNav?: "student" | "service";
  mobileServiceActive?: "center" | "orders" | "home";
};

function hrefFor(href: string, demo: boolean | "session") {
  if (!demo) return href;
  const root = demo === "session" ? "/student/demo" : "/student-demo";
  return href.replace(/^\/student(?=\/|$)/, root);
}

type IconName =
  | "home"
  | "sparkles"
  | "book"
  | "assessment"
  | "growth"
  | "star"
  | "user"
  | "bell"
  | "help"
  | "logout";

const desktopItems: ReadonlyArray<{
  key: StudentSection;
  href: string;
  label: string;
  icon: IconName;
}> = [
  { key: "home", href: "/student", label: "خانه من", icon: "home" },
  { key: "aiTutor", href: "/student/ai-tutor", label: "معلم هوشمند", icon: "sparkles" },
  { key: "courses", href: "/student/courses", label: "دوره‌های من", icon: "book" },
  { key: "assessments", href: "/student/assessments", label: "تمرین‌ها و آزمون‌ها", icon: "assessment" },
  { key: "growth", href: "/student/growth", label: "مسیر رشد", icon: "growth" },
  { key: "elite", href: "/student/elite-club", label: "باشگاه نخبگان", icon: "star" },
  { key: "account", href: "/student/profile", label: "پروفایل کاربری", icon: "user" },
  { key: "services", href: "/student/services", label: "مرکز خدمات", icon: "bell" },
];

const mobileItems: ReadonlyArray<{
  key: StudentSection;
  href: string;
  label: string;
  icon: IconName;
}> = [
  { key: "home", href: "/student", label: "خانه", icon: "home" },
  { key: "courses", href: "/student/courses", label: "دوره‌ها", icon: "book" },
  { key: "assessments", href: "/student/assessments", label: "تمرین‌ها", icon: "assessment" },
  { key: "growth", href: "/student/growth", label: "رشد", icon: "growth" },
  { key: "account", href: "/student/profile", label: "حساب", icon: "user" },
];

function Icon({ name, className = "size-5" }: { name: IconName; className?: string }) {
  const common = {
    className,
    viewBox: "0 0 24 24",
    fill: "none",
    stroke: "currentColor",
    strokeWidth: 1.8,
    strokeLinecap: "round" as const,
    strokeLinejoin: "round" as const,
    "aria-hidden": true,
  };
  switch (name) {
    case "home":
      return <svg {...common}><path d="M3 10.5 12 3l9 7.5" /><path d="M5 9.5V21h14V9.5" /><path d="M9 21v-7h6v7" /></svg>;
    case "sparkles":
      return <svg {...common}><path d="m12 3 1.5 5.5L19 10l-5.5 1.5L12 17l-1.5-5.5L5 10l5.5-1.5z" /><path d="m19 16 .7 2.3L22 19l-2.3.7L19 22l-.7-2.3L16 19l2.3-.7z" /><path d="m5 2 .6 2.4L8 5l-2.4.6L5 8l-.6-2.4L2 5l2.4-.6z" /></svg>;
    case "book":
      return <svg {...common}><rect x="5" y="3" width="14" height="18" rx="1.5" /><path d="M5 17h14" /></svg>;
    case "assessment":
      return <svg {...common}><path d="M6 3h8l5 5v13H6z" /><path d="M14 3v5h5M9 12h7M9 16h7" /></svg>;
    case "growth":
      return <svg {...common}><path d="M2 12h5l3-9 4 18 3-9h5" /></svg>;
    case "star":
      return <svg {...common}><path d="m12 3 2.7 5.5 6.1.9-4.4 4.3 1 6.1-5.4-2.9-5.4 2.9 1-6.1-4.4-4.3 6.1-.9z" /></svg>;
    case "user":
      return <svg {...common}><circle cx="12" cy="8" r="4" /><path d="M4.5 21a7.5 7.5 0 0 1 15 0" /></svg>;
    case "bell":
      return <svg {...common}><path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9" /><path d="M10 21h4" /></svg>;
    case "help":
      return <svg {...common}><circle cx="12" cy="12" r="9" /><path d="M9.8 9a2.5 2.5 0 1 1 3.6 2.3c-.9.5-1.4 1-1.4 2.2" /><path d="M12 17h.01" /></svg>;
    case "logout":
      return <svg {...common}><path d="M10 17l5-5-5-5" /><path d="M15 12H3" /><path d="M14 3h7v18h-7" /></svg>;
  }
}

function DesktopNavigation({ active, demo }: { active: StudentSection; demo: boolean | "session" }) {
  return (
    <nav aria-label="منوی دانش‌آموز" className="mt-7 min-h-0 flex-1 overflow-y-auto">
      <ul className="space-y-2">
        {desktopItems.map((item) => {
          const selected = active === item.key;
          return (
            <li key={item.key}>
              <Link
                href={hrefFor(item.href, demo)}
                aria-current={selected ? "page" : undefined}
                className={
                  "flex min-h-[46px] items-center gap-3 rounded-xl px-4 text-sm transition-colors " +
                  (selected
                    ? "bg-dena-lavender font-bold text-dena-brand"
                    : "text-dena-muted hover:bg-dena-bg hover:text-dena-ink")
                }
              >
                <Icon name={item.icon} />
                <span>{item.label}</span>
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

function MobileNavigation({ active, demo, variant = "student", serviceActive = "center" }: {
  active: StudentSection;
  demo: boolean | "session";
  variant?: "student" | "service";
  serviceActive?: "center" | "orders" | "home";
}) {
  if (variant === "service") {
    const serviceItems = [
      { key: "center", href: "/student/services", label: "مرکز خدمات" },
      { key: "orders", href: "/student/services/orders", label: "خدمات من" },
      { key: "home", href: "/student", label: "خانه" },
    ] as const;
    return <nav aria-label="ناوبری خدمات دانش‌آموز" className="fixed inset-x-0 bottom-0 z-40 border-t border-dena-border bg-white px-2 pb-[max(.55rem,env(safe-area-inset-bottom))] pt-1.5 lg:hidden">
      <ul className="mx-auto grid max-w-[430px] grid-cols-3">
        {serviceItems.map((item) => {
          const selected = serviceActive === item.key;
          return <li key={item.key}><Link href={hrefFor(item.href, demo)} aria-current={selected ? "page" : undefined}
            className={`flex min-h-[30px] items-center justify-center px-2 text-[9px] font-medium ${selected ? "text-dena-brand" : "text-dena-muted"}`}>
            {item.label}
          </Link></li>;
        })}
      </ul>
    </nav>;
  }
  return (
    <nav
      aria-label="منوی پایین دانش‌آموز"
      className="fixed inset-x-0 bottom-0 z-40 border-t border-dena-border bg-white px-3 pb-[max(.55rem,env(safe-area-inset-bottom))] pt-2 lg:hidden"
    >
      <ul className="mx-auto grid max-w-[430px] grid-cols-5">
        {mobileItems.map((item) => {
          const selected = active === item.key;
          return (
            <li key={item.key}>
              <Link
                href={hrefFor(item.href, demo)}
                aria-current={selected ? "page" : undefined}
                className={
                  "flex min-h-11 flex-col items-center justify-center gap-0.5 rounded-[14px] px-1 text-[11px] transition-colors " +
                  (selected
                    ? "bg-dena-lavender font-bold text-dena-brand"
                    : "text-dena-muted")
                }
              >
                <Icon name={item.icon} className="size-6" />
                <span>{item.label}</span>
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

export function StudentShell({ active, title, children, demo = false, mobileNav = "student", mobileServiceActive = "center" }: Props) {
  const eliteActive = active === "elite";
  const notificationsActive = active === "notifications";
  return (
    <div dir="rtl" className="min-h-screen bg-dena-bg lg:flex">
      <aside className="hidden h-screen w-[260px] shrink-0 border-l border-dena-border bg-dena-bg lg:sticky lg:top-0 lg:flex lg:flex-col lg:px-4 lg:py-5">
        <Link href={hrefFor("/student", demo)} aria-label="دنا، خانه دانش‌آموز" className="inline-flex shrink-0 self-center px-3">
          <Image src="/dena-app-logo.png" alt="دنا" width={84} height={48} priority />
        </Link>

        <DesktopNavigation active={active} demo={demo} />

        <div className="mt-auto shrink-0 border-t border-dena-border pt-4">
          <Link href={demo === "session" ? "/student/demo/support" : demo ? "/student-demo/support" : "/support"} aria-current={active === "support" ? "page" : undefined} className={`flex min-h-[44px] items-center gap-3 rounded-xl px-4 text-sm ${active === "support" ? "bg-dena-lavender font-bold text-dena-brand" : "text-dena-muted hover:bg-dena-bg hover:text-dena-ink"}`}>
            <Icon name="help" />
            <span>پشتیبانی آنلاین</span>
          </Link>
          <div className="mt-2 flex min-h-[44px] items-center gap-3 rounded-xl px-4 text-sm text-dena-muted">
            <Icon name="user" />
            <span>{demo ? "دانش‌آموز نمونه" : "دانش‌آموز دنا"}</span>
          </div>
          <Link
            href={demo === "session" ? "/student/demo/profile" : demo ? "/" : "/account"}
            className="mt-4 flex min-h-[44px] items-center gap-3 rounded-xl px-4 text-sm font-semibold text-red-600 hover:bg-red-50"
          >
            <Icon name="logout" />
            <span>{demo === "session" ? "حساب آزمایشی" : "خروج / حساب کاربری"}</span>
          </Link>
        </div>
      </aside>

      <div className="min-w-0 flex-1">
        <header className={`sticky top-0 z-30 flex min-h-[60px] items-center justify-between border-b border-dena-border bg-white/95 backdrop-blur md:px-7 lg:min-h-[80px] lg:px-10 ${mobileNav === "service" ? "px-4 max-md:min-h-[47px]" : "px-2"}`}>
          {mobileNav === "service" ? <div dir="rtl" className="flex w-full items-center justify-between md:hidden">
            <h1 className="text-xs font-extrabold text-dena-ink">{title}</h1>
            <Link href={hrefFor("/student/notifications", demo)} className="grid size-8 place-items-center rounded-lg text-dena-muted"
              aria-label="اعلان‌ها"><Icon name="bell" className="size-4" /></Link>
          </div> : <>
          <Link href={hrefFor("/student", demo)} className="order-1 lg:hidden" aria-label="دنا، خانه دانش‌آموز">
            <Image src="/dena-app-logo.png" alt="دنا" width={88} height={48} className="h-12 w-[88px] object-contain" priority />
          </Link>
          <div dir="ltr" className="order-2 flex items-center lg:hidden">
            <Link href={hrefFor("/student/notifications", demo)} className={"grid size-11 place-items-center rounded-xl hover:bg-dena-bg " + (notificationsActive ? "bg-dena-lavender text-dena-brand" : "text-dena-muted")} aria-label="اعلان‌های پشتیبانی" aria-current={notificationsActive ? "page" : undefined}>
              <Icon name="bell" />
            </Link>
            <Link
              href={hrefFor("/student/elite-club", demo)}
              className={
                "grid size-11 place-items-center rounded-xl " +
                (eliteActive ? "bg-dena-lavender text-dena-brand" : "text-dena-muted")
              }
              aria-label="باشگاه نخبگان"
              aria-current={eliteActive ? "page" : undefined}
            >
              <Icon name="star" />
            </Link>
          </div>
          <h1 className="hidden text-lg font-extrabold text-dena-ink md:text-xl lg:order-1 lg:block">{title}</h1>
          <Link href={hrefFor("/student/notifications", demo)} className={"hidden size-10 place-items-center rounded-full border border-dena-border bg-dena-bg hover:bg-dena-lavender lg:order-2 lg:grid " + (notificationsActive ? "bg-dena-lavender text-dena-brand" : "text-dena-muted")} aria-label="اعلان‌های پشتیبانی" aria-current={notificationsActive ? "page" : undefined}>
            <Icon name="bell" />
          </Link>
          </>}
          {mobileNav === "service" && <div className="hidden w-full items-center justify-between md:flex">
            <h1 className="text-lg font-extrabold text-dena-ink md:text-xl">{title}</h1>
            <Link href={hrefFor("/student/notifications", demo)} className="grid size-10 place-items-center rounded-xl text-dena-muted hover:bg-dena-bg"
              aria-label="اعلان‌ها"><Icon name="bell" /></Link>
          </div>}
        </header>

        <main id="main-content" className="mx-auto w-full max-w-[1180px] px-4 py-5 pb-24 md:px-7 md:pt-7 md:pb-24 lg:px-10 lg:py-10 lg:pb-10">
          {demo && <div role="status" className="mb-4 rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-xs font-bold leading-6 text-amber-900">نسخهٔ آزمایشی با دادهٔ ساختگی؛ اطلاعات، نمره‌ها، پرداخت و عضویت واقعی نیستند.</div>}
          <InstallStudentApp />
          {children}
        </main>
      </div>

      <MobileNavigation active={active} demo={demo} variant={mobileNav} serviceActive={mobileServiceActive} />
    </div>
  );
}
