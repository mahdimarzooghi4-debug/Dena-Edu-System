import Image from "next/image";
import Link from "next/link";
import { MobileSignIn } from "../auth/mobile-sign-in";
import { DenaPublicLayout } from "./dena-site-shell";
import "./dena-auth-pages.css";

type AuthMode = "login" | "signup" | "recovery";

const pages: Record<AuthMode, {
  eyebrow: string;
  title: string;
  description: string;
  secondary?: { label: string; href: string };
}> = {
  login: {
    eyebrow: "حساب دنا",
    title: "ورود یا ثبت‌نام",
    description: "شماره موبایل خودت را وارد کن تا کد یک‌بارمصرف دریافت کنی.",
    secondary: { label: "برای نخستین بار به دنا می‌آیی؟ ثبت‌نام کن", href: "/signup" },
  },
  signup: {
    eyebrow: "ثبت‌نام دانش‌آموز",
    title: "حساب دانش‌آموزی دنا را بساز",
    description: "با تأیید شمارهٔ موبایل، حساب دانش‌آموزی‌ات فعال می‌شود. اگر قبلاً با همین شماره حساب داری، وارد همان حساب می‌شوی.",
    secondary: { label: "قبلاً حساب ساخته‌ای؟ وارد شو", href: "/login" },
  },
  recovery: {
    eyebrow: "بازیابی حساب دنا",
    title: "دسترسی به حساب دنا",
    description: "حساب دنا رمز عبور ندارد. اگر به شمارهٔ ثبت‌شده دسترسی داری، با کد پیامکی وارد همان حساب شو.",
  },
};

function NetworkPromise({ mode }: { mode: AuthMode }) {
  const signup = mode === "signup";
  return <section className={`dena-auth-preview__visual${signup ? " dena-auth-preview__visual--signup" : ""}`} aria-label="اکوسیستم آموزشی دنا">
    <span>{signup ? "دانش‌آموزان نوآفرین ایران" : "اکوسیستم آموزشی دنا"}</span>
    <h2>{signup ? "شروع یک مسیر برای رشد تحصیلی" : mode === "login" ? "یادگیری‌ات را از همین‌جا ادامه بده" : "مسیر یادگیری ادامه دارد"}</h2>
    <p>{signup ? "در دنا، دانش‌آموز فقط به یک دوره متصل نمی‌شود؛ مسیر رشد او همراهی و پایش می‌شود." : "دوره‌های ضبط‌شده، تمرین، آزمون و مشاهده مسیر رشد؛ همه در تجربه یکپارچه دنا."}</p>
    <Image src="/figma/auth/abstract-network.webp" alt="" width={580} height={480} priority />
  </section>;
}

export function DenaAuthPage({ mode }: { mode: AuthMode }) {
  const page = pages[mode];
  const smsEnabled = process.env.DENA_SMS_ENABLED === "1" &&
    Boolean(process.env.DENA_SMS_GATEWAY_URL && process.env.DENA_SMS_GATEWAY_TOKEN &&
      process.env.DATABASE_URL && process.env.BETTER_AUTH_SECRET && process.env.BETTER_AUTH_URL);
  return <DenaPublicLayout>
    <div className={`dena-auth-preview dena-auth-preview--${mode}`}>
      <NetworkPromise mode={mode} />
      <section className="dena-auth-preview__card" aria-labelledby="dena-auth-title">
        <span className="dena-auth-preview__eyebrow">{page.eyebrow}</span>
        <h1 id="dena-auth-title">{page.title}</h1>
        <p className="dena-auth-preview__description">{page.description}</p>
        <div className="dena-auth-preview__divider" />
        {mode === "recovery" ? <>
          <Link className="dena-auth-preview__submit" href="/login">ورود با شمارهٔ ثبت‌شده</Link>
          <p className="dena-auth-preview__note">اگر به شمارهٔ ثبت‌شده دسترسی نداری، برای راهنمایی به پشتیبانی مراجعه کن. این صفحه شمارهٔ حساب را تغییر نمی‌دهد.</p>
          <Link className="dena-auth-preview__secondary" href="/support">راهنمای پشتیبانی</Link>
        </> : <>
          <MobileSignIn enabled={smsEnabled} />
          <div className="mt-4">
            <Link className="dena-auth-preview__submit" href="/student-demo">ورود آزمایشی به پنل دانش‌آموز (بدون پیامک یا پرداخت)</Link>
            <p className="dena-auth-preview__disclaimer">این پنل با داده‌های نمونه نمایش داده می‌شود و به حساب واقعی دسترسی ندارد.</p>
          </div>
          {mode === "login" && <Link className="dena-auth-preview__inline-link" href="/account/recovery">به شمارهٔ ثبت‌شده دسترسی نداری؟</Link>}
        </>}
        {page.secondary && <Link className="dena-auth-preview__secondary" href={page.secondary.href}>{page.secondary.label}</Link>}
      </section>
    </div>
  </DenaPublicLayout>;
}
