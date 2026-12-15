"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useRef, useState, type FormEvent } from "react";
import { Button } from "../ui/button";
import type { getInstituteExamEdit } from "@/server/assessments/exam-management";

type Props = NonNullable<Awaited<ReturnType<typeof getInstituteExamEdit>>>;
const field = "mt-2 block min-h-11 w-full rounded-lg border border-dena-border bg-white px-3 font-normal";

export function InstituteExamEditForm({ exam, selectedIds, questions }: Props) {
  const router = useRouter();
  const pending = useRef(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [title, setTitle] = useState(exam.title);
  const [instructions, setInstructions] = useState(exam.instructions);
  const [courseId, setCourseId] = useState(exam.courseId);
  const [startsAt, setStartsAt] = useState(exam.startsAt.slice(0, -1));
  const [endsAt, setEndsAt] = useState(exam.endsAt.slice(0, -1));
  const [durationMinutes, setDuration] = useState(exam.durationMinutes);
  const [attemptLimit, setAttemptLimit] = useState(exam.attemptLimit);
  const [passingThreshold, setPassingThreshold] = useState(exam.passingCorrectCount === null ? "" : String(exam.passingCorrectCount));
  const [selected, setSelected] = useState(selectedIds);
  const [acknowledged, setAcknowledged] = useState(false);
  const courses = new Map([[exam.courseId, exam.courseTitle], ...questions.map((q) => [q.courseId, q.courseTitle] as const)]);
  const available = questions.filter((q) => q.courseId === courseId);
  const missing = selected.filter((id) => !available.some((q) => q.id === id));
  const canSave = acknowledged && selected.length > 0 && missing.length === 0;
  const back = "/institute/exams/" + exam.id;
  function toggle(id: string) {
    setSelected((current) => current.includes(id) ? current.filter((value) => value !== id)
      : current.length < 300 ? [...current, id] : current);
    setAcknowledged(false);
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending.current || !canSave) return;
    const passingCorrectCount = passingThreshold === "" ? null : Number(passingThreshold);
    if (passingCorrectCount !== null &&
        (!Number.isInteger(passingCorrectCount) || passingCorrectCount < 1 || passingCorrectCount > selected.length)) {
      setMessage("حدنصاب باید عدد صحیحی بین یک و تعداد سؤال‌های انتخاب‌شده باشد."); return;
    }
    const start = new Date(startsAt + "Z");
    const end = new Date(endsAt + "Z");
    if (!Number.isFinite(start.getTime()) || !Number.isFinite(end.getTime()) || end <= start) {
      setMessage("زمان پایان باید بعد از زمان شروع باشد."); return;
    }
    pending.current = true; setBusy(true); setMessage("");
    try {
      const response = await fetch(`/api/institute/exams/${encodeURIComponent(exam.id)}`, {
        method: "PUT", credentials: "same-origin", cache: "no-store",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ title, instructions, courseId, startsAt: start.toISOString(),
          endsAt: end.toISOString(), durationMinutes, attemptLimit, passingCorrectCount, questionIds: selected }),
      });
      const body = await response.json().catch(() => null);
      if (!response.ok || body?.exam?.id !== exam.id) {
        setMessage(response.status === 409 ? "وضعیت آزمون تغییر کرده است؛ پیش از ادامه صفحه را تازه کنید."
          : response.status === 422 ? "دوره یا سؤال‌ها دیگر در دسترس نیستند."
          : "ذخیره تأیید نشد؛ قبل از تلاش دوباره وضعیت آزمون را بررسی کنید.");
        return;
      }
      router.push(back); router.refresh();
    } catch { setMessage("نتیجه ذخیره نامشخص است؛ پیش از تلاش دوباره وضعیت آزمون را بررسی کنید."); }
    finally { pending.current = false; setBusy(false); }
  }

  return <form onSubmit={(event) => void submit(event)} className="space-y-5">
    <fieldset disabled={busy} className="space-y-4 rounded-xl border border-dena-border bg-white p-5">
      <legend className="font-bold">مشخصات آزمون</legend>
      <label className="block text-sm font-bold">عنوان آزمون<input required minLength={3} maxLength={160} value={title} onChange={(e) => setTitle(e.target.value)} className={field} /></label>
      <label className="block text-sm font-bold">راهنمای آزمون<textarea required maxLength={2000} rows={3} value={instructions} onChange={(e) => setInstructions(e.target.value)} className={field} /></label>
      <label className="block text-sm font-bold">دوره<select required value={courseId} onChange={(e) => { setCourseId(e.target.value); setSelected([]); setAcknowledged(false); }} className={field}>
        {[...courses].map(([id, name]) => <option key={id} value={id}>{name}</option>)}
      </select></label>
      <p className="text-xs text-dena-muted">با تغییر دوره، انتخاب سؤال‌ها پاک می‌شود و باید دوباره آن‌ها را انتخاب کنید.</p>
      <div className="grid gap-4 sm:grid-cols-2">
        <label className="text-sm font-bold">شروع (UTC)<input dir="ltr" type="datetime-local" step="0.001" required value={startsAt} onChange={(e) => setStartsAt(e.target.value)} className={field}/></label>
        <label className="text-sm font-bold">پایان (UTC)<input dir="ltr" type="datetime-local" step="0.001" required value={endsAt} onChange={(e) => setEndsAt(e.target.value)} className={field}/></label>
        <label className="text-sm font-bold">مدت (دقیقه)<input required type="number" min={5} max={300} value={durationMinutes} onChange={(e) => setDuration(Number(e.target.value))} className={field}/></label>
        <label className="text-sm font-bold">تعداد دفعات مجاز<input required type="number" min={1} max={20} value={attemptLimit} onChange={(e) => setAttemptLimit(Number(e.target.value))} className={field}/></label>
      </div>
      <label className="block text-sm font-bold">حداقل پاسخ درست (اختیاری)
        <input type="number" min={1} max={Math.max(selected.length, 1)} step={1} value={passingThreshold}
          onChange={(event) => setPassingThreshold(event.target.value)} aria-describedby="passing-threshold-help" className={field} />
        <span id="passing-threshold-help" className="mt-1 block text-xs font-normal text-dena-muted">اگر خالی بماند، فقط امتیاز نمایش داده می‌شود.</span>
      </label>
      <p className="text-xs text-dena-muted">زمان‌ها به وقت جهانی UTC نمایش داده و ثبت می‌شوند، مستقل از منطقه زمانی دستگاه.</p>
    </fieldset>
    <fieldset disabled={busy} className="space-y-3 rounded-xl border border-dena-border bg-white p-5">
      <legend className="font-bold">انتخاب سؤال‌ها</legend>
      <p className="text-sm">انتخاب‌شده: {selected.length.toLocaleString("fa-IR")}</p>
      <p className="text-xs leading-6 text-dena-muted">حداکثر ۱۰۰ سؤال اخیر بانک همین آزمون به‌علاوه سؤال‌های قبلاً انتخاب‌شده نمایش داده می‌شود. ترتیب انتخاب قبلی حفظ می‌شود؛ سؤال تازه به انتها اضافه می‌شود.</p>
      {missing.length > 0 && <div role="alert" className="space-y-2 rounded-lg bg-amber-50 p-3 text-sm">برخی سؤال‌های انتخاب‌شده دیگر برای این دوره معتبر نیستند. ذخیره تا تعیین تکلیف آن‌ها ممکن نیست.
        {missing.map((id) => <div key={id}><span dir="ltr">{id}</span> <Button type="button" variant="outline" onClick={() => toggle(id)}>حذف از انتخاب آزمون</Button></div>)}
      </div>}
      {available.map((q) => <label key={q.id} className="flex items-start gap-3 rounded-lg border border-dena-border p-3 text-sm">
        <input type="checkbox" checked={selected.includes(q.id)} onChange={() => toggle(q.id)} className="mt-1"/>
        <span><span className="block font-bold">{q.prompt}</span><span className="block text-xs leading-6 text-dena-muted">{[q.option0,q.option1,q.option2,q.option3].join(" · ")}</span></span>
      </label>)}
      {available.length === 0 && <p className="text-sm text-dena-muted">سؤال قابل انتخابی برای این دوره در دسترس نیست.</p>}
      <label className="flex items-start gap-3 rounded-lg bg-dena-lavender p-3 text-sm leading-7">
        <input type="checkbox" checked={acknowledged} onChange={(e) => setAcknowledged(e.target.checked)} className="mt-2"/>
        <span>تأیید می‌کنم نسخهٔ فعلی سؤال‌های انتخاب‌شده از بانک سؤال جایگزین نسخهٔ قبلی آزمون شود. وضعیت انتشار آزمون با ذخیره تغییر نمی‌کند.</span>
      </label>
    </fieldset>
    <div className="flex flex-wrap gap-3">
      <Button type="submit" disabled={busy || !canSave}>{busy ? "در حال ذخیره…" : "ذخیره تغییرات آزمون"}</Button>
      <Link href={back} className="rounded-lg border border-dena-border px-4 py-3 text-sm font-bold">انصراف</Link>
    </div>
    {message && <p role="alert" className="text-sm text-dena-deep">{message}</p>}
  </form>;
}
