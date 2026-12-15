"use client";
import { useRouter } from "next/navigation";
import { useState, useSyncExternalStore, type FormEvent, type ReactNode } from "react";

type Command = Record<string, string>;
const subscribe = () => () => {};
const yes = () => true;
const no = () => false;
const errors: Record<number, string> = {
  400: "مقادیر فرم معتبر نیستند.",
  401: "نشست پایان یافته است؛ دوباره وارد شوید.",
  403: "دسترسی لازم برای ثبت این درخواست وجود ندارد.",
  404: "این فرصت دیگر در دسترس نیست.",
  409: "وضعیت تغییر کرده است؛ صفحه را تازه‌سازی کنید.",
};

export function EliteServiceCommand({ target, scope, fields, label, children }: {
  target: "student" | "admin"; scope?: "schedules"; fields?: Command; label: string; children?: ReactNode;
}) {
  const router = useRouter();
  const hydrated = useSyncExternalStore(subscribe, yes, no);
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState("");
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!hydrated || pending) return;
    const element = event.currentTarget;
    const entries = Array.from(new FormData(element), ([key, value]) => [key, String(value)]);
    setMessage("");
    setPending(true);
    try {
      const response = await fetch(scope === "schedules" ? `/api/${target}/elite-service-schedules` : `/api/${target}/elite-services`, {
        method: "POST", cache: "no-store", credentials: "same-origin", redirect: "error",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...Object.fromEntries(entries), ...fields }),
      });
      if (!response.ok) {
        setMessage(errors[response.status] ?? "ثبت انجام نشد. دوباره تلاش کنید.");
        return;
      }
      element.reset();
      setMessage("ثبت شد.");
      router.refresh();
    } catch { setMessage("اتصال برقرار نشد. دوباره تلاش کنید."); }
    finally { setPending(false); }
  }
  return <form method="post" className="space-y-2" onSubmit={submit}>
    {children}
    <button type="submit" disabled={!hydrated || pending} className="min-h-11 rounded-lg border border-dena-brand px-3 py-1 text-sm font-bold text-dena-brand disabled:opacity-50">
      {pending ? "در حال ثبت…" : label}
    </button>
    <p role="status" className="text-sm text-dena-muted">{message}</p>
  </form>;
}
