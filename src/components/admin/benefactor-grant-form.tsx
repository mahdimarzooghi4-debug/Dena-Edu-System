"use client";

import { useRef, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { z } from "zod";

export function BenefactorGrantForm({ action }: { action: "grant" | "revoke" }) {
  const router = useRouter();
  const grant = action === "grant";
  const requestInFlight = useRef(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [receipt, setReceipt] = useState("");
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (requestInFlight.current) return;
    const form = event.currentTarget;
    const values = new FormData(form);
    const field = (name: string) => String(values.get(name) ?? "").trim();
    const id = grant ? field("benefactorId") : field("grantId");
    const enrollmentId = field("enrollmentId");
    const paymentReference = field("paymentReference");
    setReceipt("");
    if (!z.uuid().safeParse(id).success || (grant && (!z.uuid().safeParse(enrollmentId).success || paymentReference.length < 3 || paymentReference.length > 200)) || values.get("confirm") !== "on") {
      setError("شناسه‌های معتبر و تأیید صریح لازم است.");
      return;
    }
    requestInFlight.current = true;
    setBusy(true);
    setError("");
    try {
      const response = await fetch("/api/admin/benefactor-learning-grants", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(grant
          ? { action, benefactorId: id, enrollmentId, paymentReference, paymentVerified: true }
          : { action, grantId: id }),
      });
      if (!response.ok) {
        setError(response.status === 401 || response.status === 403 ? "نشست یا دسترسی مدیریت معتبر نیست." :
          response.status === 409 ? "ثبت‌نام، حامی یا مجوز در دسترس نیست یا با اطلاعات قبلی تطبیق ندارد." :
          "ثبت این درخواست ممکن نشد.");
        return;
      }
      const result = z.object({ id: z.uuid() }).safeParse(await response.json());
      if (!result.success || (!grant && result.data.id !== id.toLowerCase())) {
        setError("نتیجهٔ درخواست قابل تأیید نبود.");
        return;
      }
      setReceipt(result.data.id);
      form.reset();
      router.refresh();
    } catch {
      setError("پاسخ قطعی دریافت نشد؛ قبل از تکرار، وضعیت مجوز را بررسی کنید.");
    } finally {
      requestInFlight.current = false;
      setBusy(false);
    }
  }

  return <form className="space-y-4" onSubmit={submit}>
    <h2 className="font-extrabold">{grant ? "ثبت مجوز" : "لغو مجوز"}</h2>
    <fieldset disabled={busy} className="space-y-3">
      <TextField name={grant ? "benefactorId" : "grantId"} label={grant ? "شناسهٔ حامی" : "شناسهٔ مجوز"} maxLength={36} />
      {grant && <>
        <TextField name="enrollmentId" label="شناسهٔ ثبت‌نام فعال دانش‌آموز" maxLength={36} />
        <TextField name="paymentReference" label="مرجع تأییدشدهٔ پرداخت" maxLength={200} />
      </>}
      <label className="flex items-start gap-2 text-sm"><input type="checkbox" name="confirm" required />
        <span>{grant ? "مدرک پرداخت را با این حامی و همین ثبت‌نام تطبیق دادم." : "لغو دسترسی این مجوز را تأیید می‌کنم."}</span>
      </label>
      <button className="rounded-lg bg-dena-brand px-4 py-2 text-sm font-bold text-white disabled:opacity-60" type="submit">
        {busy ? "در حال ثبت…" : grant ? "ثبت مجوز گزارش" : "لغو دسترسی گزارش"}
      </button>
    </fieldset>
    {error && <p className="text-sm font-bold text-red-700" role="alert">{error}</p>}
    {receipt && <p className="break-all text-sm" role="status">{grant ? "مجوز ثبت شد. شناسهٔ مجوز: " : "دسترسی لغو شد. شناسهٔ مجوز: "}<bdi>{receipt}</bdi></p>}
  </form>;
}

function TextField({ name, label, maxLength }: { name: string; label: string; maxLength: number }) {
  return <label className="block space-y-1 text-sm font-semibold">
    <span>{label}</span>
    <input name={name} dir="ltr" maxLength={maxLength} autoComplete="off" required
      className="block w-full rounded-lg border border-dena-border px-3 py-2" />
  </label>;
}
