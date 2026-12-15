"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

export function EliteIntakeAction({ endpoint, label }: { endpoint: string; label: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const [notice, setNotice] = useState("");
  async function submit() {
    setBusy(true);
    setNotice("");
    try {
      const result = await fetch(endpoint, { method: "POST",
        headers: { "Content-Type": "application/json" }, body: "{}",
      });
      if (!result.ok) {
        setNotice(result.status === 409
          ? "این درخواست دیگر قابل بررسی نیست. صفحه را تازه کنید."
          : "ثبت انجام نشد. دوباره تلاش کنید.");
        return;
      }
      setDone(true);
      router.refresh();
    } catch { setNotice("ارتباط برقرار نشد. دوباره تلاش کنید."); }
    finally { setBusy(false); }
  }
  return <div>
    <button type="button" disabled={busy || done} onClick={() => void submit()}
      className="min-h-11 rounded-xl bg-dena-brand px-4 py-2 text-sm font-bold text-white disabled:opacity-70">
      {busy ? "در حال ثبت…" : done ? "ثبت شد" : label}
    </button>
    {notice && <p role="status" className="mt-2 text-sm text-dena-muted">{notice}</p>}
  </div>;
}
