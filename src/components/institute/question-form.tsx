"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useRef, useState, type FormEvent } from "react";
import { Button } from "../ui/button";

export type InstituteQuestionCourse = {
  id: string;
  title: string;
  lessons: Array<{ id: string; title: string }>;
};
export type InstituteQuestionDraft = {
  id: string;
  prompt: string;
  option0: string;
  option1: string;
  option2: string;
  option3: string;
  correctOption: number;
  courseId: string;
  lessonAssetId: string;
};

export function InstituteQuestionForm({ courses, question }: {
  courses: InstituteQuestionCourse[];
  question?: InstituteQuestionDraft;
}) {
  const router = useRouter();
  const [courseId, setCourseId] = useState(question?.courseId ?? courses[0]?.id ?? "");
  const selectedCourse = courses.find((course) => course.id === courseId);
  const [lessonAssetId, setLessonAssetId] = useState(
    question?.lessonAssetId ?? selectedCourse?.lessons[0]?.id ?? "",
  );
  const [prompt, setPrompt] = useState(question?.prompt ?? "");
  const [options, setOptions] = useState<[string, string, string, string]>([
    question?.option0 ?? "", question?.option1 ?? "",
    question?.option2 ?? "", question?.option3 ?? "",
  ]);
  const [correctOption, setCorrectOption] = useState(question?.correctOption ?? 0);
  const [busy, setBusy] = useState(false);
  const pending = useRef(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [message, setMessage] = useState("");

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending.current || confirmDelete) return;
    pending.current = true;
    setBusy(true);
    setMessage("");
    try {
      const response = await fetch(question
        ? `/api/institute/question-bank/${encodeURIComponent(question.id)}`
        : "/api/institute/question-bank", {
        method: question ? "PATCH" : "POST",
        credentials: "same-origin",
        cache: "no-store",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ courseId, lessonAssetId, prompt, options, correctOption }),
      });
      if (!response.ok) {
        setMessage(response.status === 422
          ? "دوره یا جلسه دیگر در دسترس نیست؛ فهرست را تازه کنید."
          : response.status === 404
            ? "دسترسی این مؤسسه به سؤال یا دوره تغییر کرده است."
            : "ذخیره انجام نشد؛ اطلاعات را بررسی کنید.");
        return;
      }
      router.push("/institute/question-bank");
      router.refresh();
    } catch {
      setMessage("ارتباط با سرور برقرار نشد؛ دوباره تلاش کنید.");
    } finally {
      pending.current = false;
      setBusy(false);
    }
  }

  async function removeQuestion() {
    if (!question || !confirmDelete || pending.current) return;
    pending.current = true;
    setBusy(true);
    setMessage("");
    try {
      const response = await fetch(`/api/institute/question-bank/${encodeURIComponent(question.id)}`, {
        method: "DELETE", credentials: "same-origin", cache: "no-store",
      });
      const body = await response.json().catch(() => null);
      if (!response.ok || body?.deleted !== question.id) {
        setMessage(response.status === 409
          ? "این سؤال در آزمون استفاده شده و حذف آن مجاز نیست."
          : response.status === 404 ? "سؤال دیگر در دسترس نیست؛ فهرست را بررسی کنید."
          : "حذف تأیید نشد؛ پیش از تلاش دوباره وضعیت سؤال را بررسی کنید.");
        return;
      }
      router.push("/institute/question-bank"); router.refresh();
    } catch { setMessage("نتیجه حذف نامشخص است؛ ابتدا فهرست را بررسی کنید."); }
    finally { pending.current = false; setBusy(false); setConfirmDelete(false); }
  }

  const deletion = question ? <div className="space-y-3 rounded-xl border border-red-200 p-4">
    <p className="text-sm leading-7 text-dena-muted">حذف دائمی فقط برای سؤال استفاده‌نشده در آزمون مجاز است. سوابق آزمون حذف نمی‌شوند.</p>
    {confirmDelete ? <div className="space-y-3">
      <p className="text-sm font-bold">آیا از حذف دائمی این سؤال اطمینان دارید؟</p>
      <Button type="button" variant="outline" disabled={busy} onClick={() => void removeQuestion()}>تأیید حذف سؤال</Button>
      <Button type="button" variant="outline" disabled={busy} onClick={() => setConfirmDelete(false)}>انصراف از حذف</Button>
    </div> : <Button type="button" variant="outline" disabled={busy} onClick={() => setConfirmDelete(true)}>حذف سؤال</Button>}
  </div> : null;

  if (courses.length === 0) {
    return (
      <div className="rounded-xl border border-dena-border bg-white p-6">
        <p className="font-bold text-dena-deep">هنوز جلسهٔ آماده‌ای برای سؤال وجود ندارد.</p>
        <p className="mt-2 text-sm leading-7 text-dena-muted">
          پس از تأیید نظارت دوره و آماده‌شدن دست‌کم یک ویدئوی جلسه، می‌توانی سؤال را به همان دوره و جلسه پیوند بدهی.
        </p>
        <Link href="/institute/question-bank" className="mt-5 inline-flex text-sm font-bold text-dena-brand hover:underline">
          بازگشت به بانک سؤال
        </Link>
        {deletion}
        {message && <p role="status" className="mt-3 text-sm">{message}</p>}
      </div>
    );
  }

  return (
    <form onSubmit={(event) => void submit(event)} className="space-y-6 rounded-xl border border-dena-border bg-white p-5 md:p-8">
      <div className="grid gap-5 md:grid-cols-2">
        <label className="space-y-2 text-sm font-bold">
          <span>دورهٔ آموزشی</span>
          <select required value={courseId}
            onChange={(event) => {
              const next = courses.find((course) => course.id === event.target.value);
              setCourseId(event.target.value);
              setLessonAssetId(next?.lessons[0]?.id ?? "");
            }}
            className="block min-h-12 w-full rounded-lg border border-dena-border bg-dena-bg px-3 font-normal">
            {courses.map((course) => <option key={course.id} value={course.id}>{course.title}</option>)}
          </select>
        </label>
        <label className="space-y-2 text-sm font-bold">
          <span>جلسهٔ مرتبط</span>
          <select required value={lessonAssetId}
            onChange={(event) => setLessonAssetId(event.target.value)}
            className="block min-h-12 w-full rounded-lg border border-dena-border bg-dena-bg px-3 font-normal">
            {selectedCourse?.lessons.map((lesson) => (
              <option key={lesson.id} value={lesson.id}>{lesson.title}</option>
            ))}
          </select>
        </label>
      </div>

      <fieldset className="space-y-2">
        <legend className="text-sm font-bold">قالب سؤال</legend>
        <label className="inline-flex min-h-10 items-center gap-2 rounded-lg bg-dena-bg px-3 text-sm">
          <input type="radio" checked readOnly aria-label="چهارگزینه‌ای" />
          چهارگزینه‌ای
        </label>
      </fieldset>

      <label className="block space-y-2 text-sm font-bold">
        <span>متن سؤال</span>
        <textarea required minLength={10} maxLength={500} rows={5} value={prompt}
          onChange={(event) => setPrompt(event.target.value)}
          placeholder="صورت سؤال را در این قسمت وارد نمایید..."
          className="w-full rounded-lg border border-dena-border p-3 font-normal leading-7" />
      </label>

      <fieldset className="space-y-3">
        <legend className="mb-3 text-sm font-bold">گزینه‌های پاسخ</legend>
        {options.map((option, index) => (
          <div key={index} className="flex items-center gap-3">
            <input type="radio" name="correct-option" required
              aria-label={`گزینهٔ ${index + 1} پاسخ صحیح است`}
              checked={correctOption === index} onChange={() => setCorrectOption(index)} />
            <input required maxLength={160} value={option}
              aria-label={`متن گزینهٔ ${index + 1}`}
              onChange={(event) => setOptions((current) => current.map((value, item) =>
                item === index ? event.target.value : value) as typeof current)}
              placeholder={`گزینهٔ ${(index + 1).toLocaleString("fa-IR")}`}
              className="min-h-11 flex-1 rounded-lg border border-dena-border px-3 text-sm" />
          </div>
        ))}
      </fieldset>

      <p className="border-t border-dena-border pt-4 text-xs leading-6 text-dena-muted">
        پاسخ صحیح فقط برای ارزیابی داخلی استفاده می‌شود و در اختیار دانش‌آموز قرار نمی‌گیرد.
      </p>
      <div className="flex flex-wrap gap-3">
        <Button type="submit" disabled={busy || confirmDelete}>
          {busy ? "در حال ذخیره…" : "ذخیره سؤال"}
        </Button>
        <Link href="/institute/question-bank"
          className="inline-flex min-h-12 items-center justify-center rounded-xl border border-dena-border bg-white px-5 py-3 text-sm font-semibold text-dena-ink hover:bg-dena-bg">
          انصراف
        </Link>
      </div>
      {deletion}
      {message && <p role="status" className="text-sm leading-7 text-dena-deep">{message}</p>}
    </form>
  );
}
