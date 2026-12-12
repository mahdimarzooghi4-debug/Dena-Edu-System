"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { Button } from "../ui/button";

type Question = {
  id: string; prompt: string; option0: string; option1: string;
  option2: string; option3: string; position: number;
  selectedOption: number | null;
};
type Attempt = {
  id: string; status: "in_progress" | "submitted" | "expired";
  deadlineAt: Date; questions: Question[];
  correctCount?: number | null; totalPoints?: number | null; earnedPoints?: number | null;
};

export function StudentExamAttempt({ examId, attempt }: { examId: string; attempt: Attempt }) {
  const router = useRouter();
  const [answers, setAnswers] = useState<Record<string, number>>(() =>
    Object.fromEntries(attempt.questions.flatMap((question) =>
      question.selectedOption === null ? [] : [[question.id, question.selectedOption]],
    )));
  const [seconds, setSeconds] = useState(() => Math.max(
    0, Math.floor((new Date(attempt.deadlineAt).getTime() - Date.now()) / 1000),
  ));
  const [serverExpired, setServerExpired] = useState(false);
  const automaticSubmitStarted = useRef(false);
  const timeUp = seconds === 0 || serverExpired;
  const [saving, setSaving] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [message, setMessage] = useState("");
  const result = attempt.status !== "in_progress";
  const answeredCount = useMemo(() => Object.keys(answers).length, [answers]);

  useEffect(() => {
    if (result) return;
    const timer = window.setInterval(() => setSeconds(Math.max(0,
      Math.floor((new Date(attempt.deadlineAt).getTime() - Date.now()) / 1000),
    )), 1000);
    return () => window.clearInterval(timer);
  }, [attempt.deadlineAt, result]);

  useEffect(() => {
    if (!timeUp || result || submitting || saving || automaticSubmitStarted.current) return;
    automaticSubmitStarted.current = true;
    void submit();
    // The deadline, not local state, is the authority for final submission.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [timeUp, result, submitting, saving]);

  async function choose(questionId: string, selectedOption: number) {
    if (saving || submitting || result || timeUp) return;
    setSaving(true); setMessage("");
    const next = { ...answers, [questionId]: selectedOption };
    try {
      const response = await fetch("/api/student/exams/" + encodeURIComponent(examId) +
        "/attempts/" + encodeURIComponent(attempt.id) + "/answers", {
        method: "PATCH", credentials: "same-origin", cache: "no-store",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ answers: [{ questionId, selectedOption }] }),
      });
      if (!response.ok) {
        setMessage("ذخیرهٔ پاسخ انجام نشد؛ اتصال را بررسی کنید.");
        router.refresh();
        return;
      }
      const receipt: { saved?: number; expired?: boolean } = await response.json();
      if (receipt.expired === true) {
        // The server already finalized this attempt: the current answer was not saved.
        automaticSubmitStarted.current = true;
        setServerExpired(true);
        setMessage("زمان آزمون به پایان رسید؛ این پاسخ ذخیره نشد.");
        router.refresh();
        return;
      }
      if (receipt.saved !== 1) throw new Error("answer_not_saved");
      setAnswers(next);
    } catch {
      setMessage("پاسخ ذخیره نشد؛ دوباره انتخاب کنید.");
    } finally { setSaving(false); }
  }

  async function submit() {
    if (submitting || result) return;
    setSubmitting(true); setMessage("");
    try {
      const response = await fetch("/api/student/exams/" + encodeURIComponent(examId) +
        "/attempts/" + encodeURIComponent(attempt.id), {
        method: "POST", credentials: "same-origin", cache: "no-store",
      });
      if (!response.ok) throw new Error("submit_failed");
      const receipt: { status?: string } = await response.json();
      if (receipt.status !== "submitted" && receipt.status !== "expired") {
        throw new Error("unexpected_exam_status");
      }
      router.refresh();
      setMessage(receipt.status === "expired" ? "زمان آزمون به پایان رسید؛ پاسخ‌های ذخیره‌شده ثبت شدند." : "پاسخ‌ها ثبت شدند.");
    } catch {
      setMessage("ثبت نهایی انجام نشد؛ دوباره تلاش کنید.");
      setSubmitting(false);
    }
  }

  if (result) return <section aria-live="polite" className="min-w-0 break-words rounded-2xl border border-dena-border bg-white p-4 md:p-6">
    <p className="text-sm font-bold text-dena-brand">{attempt.status === "expired" ? "زمان آزمون به پایان رسید" : "آزمون ثبت شد"}</p>
    <h2 className="mt-2 text-xl font-extrabold text-dena-deep">نتیجهٔ شما</h2>
    <p className="mt-3 text-lg">{attempt.earnedPoints ?? 0} از {attempt.totalPoints ?? attempt.questions.length} امتیاز</p>
    <p className="mt-2 text-sm text-dena-muted">تعداد پاسخ درست: {attempt.correctCount ?? 0}</p>
    <div className="mt-5 flex flex-wrap gap-4">
      <Link href={"/student/exams/" + encodeURIComponent(examId)} className="inline-flex min-h-11 items-center text-sm font-bold text-dena-brand hover:underline">بازگشت به جزئیات آزمون</Link>
      <Link href="/student/growth" className="inline-flex min-h-11 items-center text-sm font-bold text-dena-brand hover:underline">رفتن به مسیر رشد</Link>
    </div>
  </section>;

  const minutes = Math.floor(seconds / 60);
  const remainder = seconds % 60;
  return <form onSubmit={(event) => { event.preventDefault(); void submit(); }} className="space-y-5">
    <div className="sticky top-[60px] z-10 lg:top-[80px] flex flex-wrap items-center justify-between gap-3 rounded-xl border border-dena-border bg-white/95 p-4 shadow-sm">
      <p className="font-extrabold text-dena-deep" aria-live="polite">
        زمان باقی‌مانده: {String(minutes).padStart(2, "0")}:{String(remainder).padStart(2, "0")}
      </p><p className="text-sm text-dena-muted">{answeredCount} از {attempt.questions.length} پاسخ ذخیره شد</p>
    </div>
    {attempt.questions.map((question, index) => {
      const options = [question.option0, question.option1, question.option2, question.option3];
      return <fieldset key={question.id} className="min-w-0 space-y-3 break-words rounded-2xl border border-dena-border bg-white p-4 md:p-5">
        <legend className="max-w-full break-words font-extrabold leading-7 text-dena-deep">
          سؤال {(index + 1).toLocaleString("fa-IR")} — {question.prompt}
        </legend>
        {options.map((option, optionIndex) => <label key={optionIndex}
          className={"flex cursor-pointer items-start gap-3 rounded-lg border p-3 text-sm leading-6 " +
            (answers[question.id] === optionIndex ? "border-dena-brand bg-dena-lavender" : "border-dena-border")}>
          <input type="radio" name={question.id} checked={answers[question.id] === optionIndex}
            disabled={saving || submitting || timeUp}
            onChange={() => void choose(question.id, optionIndex)} className="mt-1 accent-dena-brand" />
          <span>{option}</span>
        </label>)}
      </fieldset>;
    })}
    <Button type="submit" disabled={saving || submitting || serverExpired}>
      {submitting ? "در حال ثبت…" : "ثبت نهایی پاسخ‌ها"}
    </Button>
    {message && <p role="status" className="text-sm text-dena-deep">{message}</p>}
  </form>;
}
