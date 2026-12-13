"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";

type Decision = "" | "approved" | "rejected";

export function EliteDecisionForm({ applicationId }: { applicationId: string }) {
  const router = useRouter();
  const [decision, setDecision] = useState<Decision>("");
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const [notice, setNotice] = useState("");

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!decision || busy || done) return;
    setBusy(true);
    setNotice("");
    try {
      const result = await fetch(`/api/admin/elite-intake/${applicationId}/decision`, {
        method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ decision }),
      });
      if (!result.ok) {
        setNotice(result.status === 409
          ? "این درخواست دیگر قابل تصمیم‌گیری نیست. صفحه را تازه کنید."
          : "تصمیم ثبت نشد. دوباره تلاش کنید.");
        return;
      }
      setDone(true);
      router.refresh();
    } catch { setNotice("ارتباط برقرار نشد. دوباره تلاش کنید."); }
    finally { setBusy(false); }
  }

  return <form onSubmit={submit} className="space-y-2 border-t border-dena-border pt-3">
    <label className="block text-sm font-bold">
      تصمیم نهایی عضویت
      <select className="mr-3 min-h-11 rounded-lg border border-dena-border px-3" required disabled={busy || done}
        value={decision} onChange={(event) => {
          const value = event.target.value;
          setDecision(value === "approved" || value === "rejected" ? value : "");
        }}>
        <option value="">انتخاب کنید</option>
        <option value="approved">پذیرش عضویت</option>
        <option value="rejected">رد عضویت</option>
      </select>
    </label>
    <p className="text-sm text-dena-muted">این تصمیم نهایی است و هیچ حمایت مالی یا خدمتی را فعال نمی‌کند.</p>
    <button type="submit" disabled={!decision || busy || done}
      className="min-h-11 rounded-xl bg-dena-brand px-4 py-2 text-sm font-bold text-white disabled:opacity-70">
      {busy ? "در حال ثبت…" : done ? "تصمیم ثبت شد" : "ثبت تصمیم نهایی"}
    </button>
    {notice && <p role="status" className="text-sm text-dena-muted">{notice}</p>}
  </form>;
}
