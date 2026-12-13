"use client";

import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { z } from "zod";

export function StudentExamStartAction({ examId, label, className = "" }: { examId: string; label: string; className?: string }) {
  const router = useRouter();
  const dialog = useRef<HTMLDialogElement>(null);
  const pending = useRef(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");

  async function start() {
    if (pending.current) return;
    pending.current = true;
    setBusy(true);
    setMessage("");
    let navigating = false;
    try {
      const response = await fetch("/api/student/exams/" + encodeURIComponent(examId) + "/attempts", {
        method: "POST", credentials: "same-origin", cache: "no-store",
      });
      const result = await response.json() as { attemptId?: string; error?: string };
      if (!response.ok || !z.uuid().safeParse(result.attemptId).success) {
        setMessage(result.error === "outside_schedule"
          ? "زمان شرکت در آزمون به پایان رسیده است."
          : "شروع آزمون ممکن نشد؛ زمان‌بندی و دسترسی را بررسی کنید.");
        return;
      }
      router.push("/student/exams/" + encodeURIComponent(examId) +
        "/attempt/" + encodeURIComponent(result.attemptId!));
      navigating = true;
    } catch {
      setMessage("ارتباط با سرور برقرار نشد؛ وضعیت آزمون را دوباره بررسی کنید.");
    } finally {
      if (!navigating) {
        pending.current = false;
        setBusy(false);
      }
    }
  }

  return <>
    <button type="button" onClick={() => { setMessage(""); dialog.current?.showModal(); }}
      className={"inline-flex min-h-11 items-center rounded-xl bg-dena-brand px-5 text-sm font-bold text-white hover:bg-dena-deep " + className}>
      {label}
    </button>
    <dialog ref={dialog} aria-labelledby="exam-start-title"
      onCancel={(event) => { if (pending.current) event.preventDefault(); }}
      className="m-auto w-[calc(100%-2rem)] max-w-md space-y-4 rounded-[22px] bg-white p-6 text-dena-deep shadow-xl backdrop:bg-black/40">
      <h2 id="exam-start-title" className="text-xl font-extrabold">آماده‌ای آزمون را شروع کنی؟</h2>
      <p className="text-sm leading-7 text-dena-muted">
        پس از شروع، زمان آزمون در سرور تعیین می‌شود. پاسخ‌ها پس از تأیید ذخیره از سرور ثبت خواهند شد.
      </p>
      {message && <p role="alert" className="text-sm text-red-700">{message}</p>}
      <div className="flex flex-wrap justify-end gap-3">
        <button type="button" disabled={busy} onClick={() => dialog.current?.close()}
          className="min-h-11 rounded-xl border border-dena-border px-4 text-sm font-bold text-dena-deep">بازگشت</button>
        <button type="button" disabled={busy} onClick={() => void start()}
          className="min-h-11 rounded-xl bg-dena-brand px-4 text-sm font-bold text-white disabled:opacity-60">
          {busy ? "در حال شروع…" : "شروع آزمون"}
        </button>
      </div>
    </dialog>
  </>;
}
