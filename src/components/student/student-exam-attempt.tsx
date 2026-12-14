"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Button } from "../ui/button";
import { studentExamReauthenticationUrl } from "../../lib/auth-continuation";

type Question = {
  id: string; prompt: string; option0: string; option1: string;
  option2: string; option3: string; position: number;
  selectedOption: number | null;
};
type Attempt = {
  id: string; status: "in_progress" | "submitted" | "expired";
  deadlineAt: Date; questions: Question[];
  correctCount?: number | null; totalPoints?: number | null; earnedPoints?: number | null;
  passingThreshold?: { minCorrectCount: number; met: boolean };
};

const fa = (value: number) => value.toLocaleString("fa-IR");

function ExamCountdown({ deadlineAt, onExpire, className = "", testId }: {
  deadlineAt: Date; onExpire: () => void; className?: string; testId?: string;
}) {
  // Do not render a wall-clock value until hydration: SSR and the browser
  // can disagree by a second, which can discard already-open exam controls.
  const [seconds, setSeconds] = useState<number | null>(null);
  useEffect(() => {
    const update = () => {
      const remaining = Math.max(0,
        Math.ceil((new Date(deadlineAt).getTime() - Date.now()) / 1000),
      );
      setSeconds(remaining);
      if (remaining === 0) {
        onExpire();
        window.clearInterval(timer);
      }
    };
    const timer = window.setInterval(update, 1000);
    const initialUpdate = window.setTimeout(update, 0);
    return () => {
      window.clearTimeout(initialUpdate);
      window.clearInterval(timer);
    };
  }, [deadlineAt, onExpire]);
  const clock = seconds === null ? "—:—"
    : `${fa(Math.floor(seconds / 60)).padStart(2, "۰")}:${fa(seconds % 60).padStart(2, "۰")}`;
  return <span data-testid={testId} className={className}>زمان باقی‌مانده: {clock}</span>;
}

export function StudentExamAttempt({ examId, attempt }: { examId: string; attempt: Attempt }) {
  const router = useRouter();
  const [answers, setAnswers] = useState<Record<string, number>>(() =>
    Object.fromEntries(attempt.questions.flatMap((question) =>
      question.selectedOption === null ? [] : [[question.id, question.selectedOption]],
    )));
  const [currentIndex, setCurrentIndex] = useState(() => {
    const firstUnanswered = attempt.questions.findIndex((question) => question.selectedOption === null);
    return firstUnanswered < 0 ? Math.max(0, attempt.questions.length - 1) : firstUnanswered;
  });
  const [mapOpen, setMapOpen] = useState(false);
  const mapDialog = useRef<HTMLDialogElement>(null);

  function openQuestionMap() {
    const dialog = mapDialog.current;
    if (!dialog || dialog.open) return;
    dialog.showModal();
    setMapOpen(true);
  }

  function closeQuestionMap() {
    if (mapDialog.current?.open) mapDialog.current.close();
    setMapOpen(false);
  }
  const [timeExpired, setTimeExpired] = useState(false);
  const [serverExpired, setServerExpired] = useState(false);
  const automaticSubmitStarted = useRef(false);
  const timeUp = timeExpired || serverExpired;
  const markTimeExpired = useCallback(() => setTimeExpired(true), []);
  const [saving, setSaving] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [message, setMessage] = useState("");
  const [authRequired, setAuthRequired] = useState(false);
  const result = attempt.status !== "in_progress";
  const answeredCount = useMemo(() => Object.keys(answers).length, [answers]);
  const question = attempt.questions[currentIndex];
  const options = question ? [question.option0, question.option1, question.option2, question.option3] : [];
  const isLastQuestion = currentIndex >= attempt.questions.length - 1;

  useEffect(() => {
    if (!mapOpen || result) return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => { document.body.style.overflow = previousOverflow; };
  }, [mapOpen, result]);

  async function choose(questionId: string, selectedOption: number) {
    if (saving || submitting || result || timeUp || authRequired) return;
    setSaving(true); setMessage("");
    const next = { ...answers, [questionId]: selectedOption };
    try {
      const response = await fetch("/api/student/exams/" + encodeURIComponent(examId) +
        "/attempts/" + encodeURIComponent(attempt.id) + "/answers", {
        method: "PATCH", credentials: "same-origin", cache: "no-store",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ answers: [{ questionId, selectedOption }] }),
      });
      if (response.status === 401) {
        closeQuestionMap();
        setAuthRequired(true);
        return;
      }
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
    if (submitting || result || authRequired) return;
    setSubmitting(true); setMessage("");
    try {
      const response = await fetch("/api/student/exams/" + encodeURIComponent(examId) +
        "/attempts/" + encodeURIComponent(attempt.id), {
        method: "POST", credentials: "same-origin", cache: "no-store",
      });
      if (response.status === 401) {
        closeQuestionMap();
        setAuthRequired(true);
        setSubmitting(false);
        return;
      }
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

  useEffect(() => {
    if (!timeUp || result || submitting || saving || authRequired || automaticSubmitStarted.current) return;
    automaticSubmitStarted.current = true;
    void submit();
    // The deadline, not local state, is the authority for final submission.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [timeUp, result, submitting, saving, authRequired]);

  if (authRequired) return <section role="status" className="space-y-3 rounded-2xl border border-dena-border bg-white p-4 md:p-6">
    <h2 className="text-xl font-extrabold text-dena-deep">برای ادامهٔ آزمون دوباره وارد شو</h2>
    <p>درخواست آخر ثبت نشد. پاسخ‌های ذخیره‌شده باقی مانده‌اند و زمان آزمون متوقف نمی‌شود.</p>
    <Link href={studentExamReauthenticationUrl(examId, attempt.id)} className="inline-flex min-h-11 items-center text-sm font-bold text-dena-brand hover:underline">
      ورود دوباره و بازگشت به آزمون
    </Link>
  </section>;

  if (result) return <section aria-live="polite" className="min-w-0 break-words rounded-2xl border border-dena-border bg-white p-4 md:p-6">
    <p className="text-sm font-bold text-dena-brand">{attempt.status === "expired" ? "زمان آزمون به پایان رسید" : "آزمون ثبت شد"}</p>
    <h2 className="mt-2 text-xl font-extrabold text-dena-deep">نتیجهٔ شما</h2>
    <p className="mt-3 text-lg">{fa(attempt.earnedPoints ?? 0)} از {fa(attempt.totalPoints ?? attempt.questions.length)} امتیاز</p>
    <p className="mt-2 text-sm text-dena-muted">تعداد پاسخ درست: {fa(attempt.correctCount ?? 0)}</p>
    {attempt.status === "submitted" && attempt.passingThreshold &&
    <p className="mt-2 text-sm text-dena-deep">
      {attempt.passingThreshold.met ? "حدنصاب را کسب کردی." : "حدنصاب را کسب نکردی."}{" "}
      حداقل پاسخ درست: {fa(attempt.passingThreshold.minCorrectCount)}
    </p>}
  <div className="mt-5 flex flex-wrap gap-4">
      <Link href={"/student/exams/" + encodeURIComponent(examId)} className="inline-flex min-h-11 items-center text-sm font-bold text-dena-brand hover:underline">بازگشت به جزئیات آزمون</Link>
      <Link href="/student/growth" className="inline-flex min-h-11 items-center text-sm font-bold text-dena-brand hover:underline">رفتن به مسیر رشد</Link>
    </div>
  </section>;


  return <form onSubmit={(event) => { event.preventDefault(); void submit(); }} className="space-y-5">
    <div className="space-y-4 md:hidden">
      <div dir="ltr" className="flex w-full items-center justify-between gap-2">
        <p dir="rtl" className="shrink-0 text-sm font-extrabold text-dena-brand">
          پرسش {fa(currentIndex + 1)} از {fa(attempt.questions.length)}
        </p>
        <p dir="rtl" aria-live="polite" className="shrink-0 rounded-full bg-white px-2 py-1 text-[10px] font-bold text-dena-muted"><ExamCountdown deadlineAt={attempt.deadlineAt} onExpire={markTimeExpired} testId="mobile-exam-countdown" /></p>
        <span dir="rtl" className="shrink-0 rounded-full bg-dena-lavender px-2.5 py-1 text-xs font-extrabold text-dena-brand">
          آزمون یادگیری
        </span>
      </div>

      {question && <section className="space-y-4 rounded-2xl border border-dena-border bg-white p-5">
        <h2 data-testid="mobile-exam-question-prompt" className="w-full break-words text-right text-lg font-extrabold leading-7 text-dena-deep">
          {question.prompt}
        </h2>
        <div className="h-px w-full bg-dena-border" />
        <fieldset disabled={saving || submitting || timeUp}
          className="min-w-0 space-y-2.5" aria-label={`پاسخ‌های پرسش ${fa(currentIndex + 1)}`}>
          {options.map((option, optionIndex) => {
            const selected = answers[question.id] === optionIndex;
            return <label key={optionIndex}
              className={`flex min-h-[68px] cursor-pointer items-center gap-4 rounded-2xl border p-4 text-right transition-colors ${selected
                ? "border-2 border-dena-brand text-dena-brand"
                : "border-dena-border text-dena-deep"}`}>
              <input type="radio" name={`mobile-${question.id}`} checked={selected}
                onChange={() => void choose(question.id, optionIndex)}
                className="sr-only" aria-label={`گزینه ${fa(optionIndex + 1)}: ${option}`} />
              <span aria-hidden="true" className={`flex size-8 shrink-0 items-center justify-center rounded-full border text-sm font-extrabold ${selected
                ? "border-dena-brand bg-dena-brand text-white"
                : "border-dena-border bg-dena-lavender text-dena-muted"}`}>
                {fa(optionIndex + 1)}
              </span>
              <span className="min-w-0 flex-1 text-base font-semibold leading-6">{option}</span>
            </label>;
          })}
        </fieldset>

        <div className="h-px w-full bg-dena-border" />
        <div>
          <button type="button" data-testid="mobile-question-map-trigger" aria-expanded={mapOpen} aria-haspopup="dialog" aria-controls="mobile-question-map" onClick={openQuestionMap}
            className="flex min-h-11 w-full items-center justify-center gap-2 rounded-[10px] bg-dena-lavender px-3 text-[13px] font-extrabold text-dena-brand">
            مشاهدهٔ نقشهٔ پرسش‌ها
            <span aria-hidden="true">⌄</span>
          </button>
        </div>

        <div dir="ltr" className="flex items-center justify-between gap-3">
          {isLastQuestion || timeUp
            ? <button key="submit-exam" type="submit" disabled={saving || submitting || serverExpired}
                className="flex h-12 w-[calc(50%-6px)] max-w-[150px] items-center justify-center rounded-xl bg-dena-brand px-3 text-[15px] font-extrabold text-white disabled:opacity-60">
                {submitting ? "در حال ثبت…" : "ثبت نهایی پاسخ‌ها"}
              </button>
            : <button key="advance-question" type="button" disabled={saving || submitting || timeUp}
                onClick={(event) => {
                  // Advancing can render the final submit control in the same click.
                  // Never let this navigation event submit the outer exam form.
                  event.preventDefault();
                  setCurrentIndex((index) => Math.min(index + 1, attempt.questions.length - 1));
                }}
                className="flex h-12 w-[calc(50%-6px)] max-w-[150px] items-center justify-center rounded-xl bg-dena-brand px-3 text-[15px] font-extrabold text-white disabled:opacity-60">
                سوال بعدی
              </button>}
          <button type="button" disabled={currentIndex === 0 || saving || submitting}
            onClick={() => setCurrentIndex((index) => Math.max(index - 1, 0))}
            className="flex h-12 w-[calc(50%-6px)] max-w-[130px] items-center justify-center rounded-xl border border-dena-brand/30 bg-dena-lavender px-3 text-[15px] font-extrabold text-dena-brand disabled:opacity-60">
            سوال قبلی
          </button>
        </div>
      </section>}
      {message && <p role="status" className="text-sm text-dena-deep">{message}</p>}
    </div>

    <dialog ref={mapDialog} id="mobile-question-map" data-testid="mobile-question-map-overlay"
      aria-labelledby="mobile-question-map-title" onClose={() => setMapOpen(false)}
      className="fixed inset-x-0 bottom-0 top-auto m-0 max-h-[85vh] max-h-[85dvh] w-full max-w-none overflow-y-auto overscroll-contain rounded-t-[24px] bg-white px-5 pb-8 pt-5 shadow-2xl backdrop:bg-black/40">
          <section>
            <div className="mx-auto mb-5 h-1 w-10 rounded-full bg-dena-border" />
            <div className="flex items-center justify-between border-b border-dena-border pb-4">
              <h2 id="mobile-question-map-title" className="text-base font-extrabold text-dena-deep">
                نقشهٔ پرسش‌ها
              </h2>
              <button type="button" data-testid="mobile-question-map-close" aria-label="بستن نقشهٔ پرسش‌ها" onClick={closeQuestionMap}
                className="flex size-8 items-center justify-center rounded-full bg-dena-lavender text-lg font-bold text-dena-muted">
                ×
              </button>
            </div>

            <div dir="rtl" className="mx-auto my-5 grid w-fit grid-cols-5 gap-3" aria-label="پرسش‌های آزمون">
              {attempt.questions.map((item, index) => {
                const active = index === currentIndex;
                const answered = answers[item.id] !== undefined;
                const state = active ? "فعلی" : answered ? "پاسخ‌داده‌شده" : "بدون پاسخ";
                return <button key={item.id} type="button" data-testid={`mobile-question-map-item-${index + 1}`} aria-current={active ? "step" : undefined}
                  aria-label={`رفتن به پرسش ${fa(index + 1)}، ${state}`}
                  onClick={() => { setCurrentIndex(index); closeQuestionMap(); }}
                  className={`flex size-10 items-center justify-center rounded-full border text-sm font-extrabold ${active
                    ? "border-dena-brand bg-dena-brand text-white"
                    : answered
                      ? "border-dena-brand bg-white text-dena-brand"
                      : "border-dena-border bg-white text-dena-muted"}`}>
                  {fa(index + 1)}
                </button>;
              })}
            </div>

            <div className="flex items-center justify-center gap-4 border-y border-dena-border py-4 text-[11px] text-dena-muted">
              <span className="flex items-center gap-1.5 whitespace-nowrap">
                <span aria-hidden="true" className="block size-2.5 rounded-full bg-dena-brand" /> فعلی
              </span>
              <span className="flex items-center gap-1.5 whitespace-nowrap">
                <span aria-hidden="true" className="block size-2.5 rounded-full border border-dena-brand bg-white" /> پاسخ‌داده‌شده
              </span>
              <span className="flex items-center gap-1.5 whitespace-nowrap">
                <span aria-hidden="true" className="block size-2.5 rounded-full border border-dena-border bg-white" /> بدون پاسخ
              </span>
            </div>

            <p className="py-4 text-center text-xs text-dena-muted">
              {fa(answeredCount)} پرسش پاسخ‌داده‌شده · {fa(Math.max(0, attempt.questions.length - answeredCount))} پرسش بدون پاسخ
            </p>
            <button type="button" onClick={closeQuestionMap}
              className="flex h-12 w-full items-center justify-center rounded-xl bg-dena-brand text-[15px] font-extrabold text-white">
              بازگشت به آزمون
            </button>
          </section>
    </dialog>

    <div className="hidden space-y-5 md:block">
      <div className="sticky top-[60px] z-10 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-dena-border bg-white/95 p-4 shadow-sm lg:top-[80px]">
        <p className="font-extrabold text-dena-deep" aria-live="polite"><ExamCountdown deadlineAt={attempt.deadlineAt} onExpire={markTimeExpired} /></p><p className="text-sm text-dena-muted">{fa(answeredCount)} از {fa(attempt.questions.length)} پاسخ ذخیره شد</p>
      </div>
      {attempt.questions.map((item, index) => {
        const desktopOptions = [item.option0, item.option1, item.option2, item.option3];
        return <fieldset key={item.id} className="min-w-0 space-y-3 break-words rounded-2xl border border-dena-border bg-white p-4 md:p-5">
          <legend className="max-w-full break-words font-extrabold leading-7 text-dena-deep">
            سؤال {fa(index + 1)} — {item.prompt}
          </legend>
          {desktopOptions.map((option, optionIndex) => <label key={optionIndex}
            className={`flex cursor-pointer items-start gap-3 rounded-lg border p-3 text-sm leading-6 ${answers[item.id] === optionIndex ? "border-dena-brand bg-dena-lavender" : "border-dena-border"}`}>
            <input type="radio" name={item.id} checked={answers[item.id] === optionIndex}
              disabled={saving || submitting || timeUp}
              onChange={() => void choose(item.id, optionIndex)} className="mt-1 accent-dena-brand" />
            <span>{option}</span>
          </label>)}
        </fieldset>;
      })}
      <Button type="submit" disabled={saving || submitting || serverExpired}>
        {submitting ? "در حال ثبت…" : "ثبت نهایی پاسخ‌ها"}
      </Button>
      {message && <p role="status" className="text-sm text-dena-deep">{message}</p>}
    </div>
  </form>;
}
