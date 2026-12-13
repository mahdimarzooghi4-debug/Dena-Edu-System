"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";

type Candidate = { id: string; name: string };
export function CounselingAssignmentForm({ orderId, assignment, candidates }: {
  orderId: string; assignment: { id: string; affiliationId: string } | null; candidates: Candidate[];
}) {
  const router = useRouter();
  const [selected, setSelected] = useState("");
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const current = candidates.find(({ id }) => id === assignment?.affiliationId);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!selected || busy) return;
    setBusy(true);
    setNotice("");
    try {
      const result = await fetch(`/api/institute/service-orders/${orderId}/counseling-assignment`, {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ affiliationId: selected === "remove" ? null : selected,
          expectedAssignmentId: assignment?.id ?? null }),
      });
      if (!result.ok) {
        setNotice(result.status === 409
          ? "تخصیص تغییر کرده است. صفحه را تازه کنید."
          : "تخصیص ثبت نشد. دسترسی یا وضعیت همکار را بررسی کنید.");
        return;
      }
      setSelected("");
      setNotice("تخصیص به‌روزرسانی شد.");
      router.refresh();
    } catch { setNotice("ارتباط برقرار نشد. دوباره تلاش کنید."); }
    finally { setBusy(false); }
  }

  return <form onSubmit={submit} className="space-y-4">
    <p>{assignment ? (current ? `مشاور فعلی: ${current.name}` : "تخصیص فعلی ثبت شده؛ وضعیت دسترسی همکار از فهرست مجاز تأیید نشد.") : "هنوز مشاوری تخصیص نیافته است."}</p>
    {!candidates.length && !assignment ? <p>همکار واجد شرایط قابل انتخاب نیست.</p> : <>
      <label className="block text-sm font-bold">
        تخصیص مشاور
        <select className="mt-2 block min-h-11 w-full rounded-lg border px-3" required disabled={busy}
          value={selected} onChange={(event) => setSelected(event.target.value)}>
          <option value="">انتخاب کنید</option>
          {candidates.filter(({ id }) => id !== assignment?.affiliationId).map((candidate) =>
            <option key={candidate.id} value={candidate.id}>{candidate.name}</option>)}
          {assignment && <option value="remove">لغو تخصیص فعلی</option>}
        </select>
      </label>
      <button type="submit" className="min-h-11 rounded-lg bg-dena-brand px-4 font-bold text-white disabled:opacity-70"
        disabled={!selected || busy}>{busy ? "در حال ثبت…" : "ذخیرهٔ تخصیص"}</button>
    </>}
    {notice && <p role="status">{notice}</p>}
  </form>;
}
