"use client";

import { useRouter } from "next/navigation";
import { useRef, useState } from "react";

export function InstituteNotificationReadControls({ ids, label }: { ids: string[]; label: string }) {
  const router = useRouter();
  const pending = useRef(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  async function mark() {
    if (pending.current) return;
    pending.current = true;
    setBusy(true);
    setMessage("");
    let failed = false;
    try {
      // Bounded sequential updates; each existing API verifies ownership and origin.
      for (const id of ids) {
        try {
          const result = await fetch("/api/support/notifications/" + encodeURIComponent(id), {
            method: "PATCH", credentials: "same-origin", cache: "no-store",
            headers: { "Content-Type": "application/json" }, body: JSON.stringify({}),
          });
          if (!result.ok) failed = true;
        } catch { failed = true; }
      }
      if (failed) setMessage("برخی اعلان‌ها تأیید نشدند؛ وضعیت تازه را بررسی کنید.");
      router.refresh();
    } finally {
      pending.current = false;
      setBusy(false);
    }
  }
  return <div className="space-y-2">
    <button type="button" disabled={busy || !ids.length} onClick={() => void mark()}
      className="min-h-10 rounded-lg border border-dena-border bg-white px-4 text-sm font-bold text-dena-brand disabled:opacity-50">
      {busy ? "در حال ثبت…" : label}
    </button>
    {message && <p role="alert" className="text-xs text-red-700">{message}</p>}
  </div>;
}
