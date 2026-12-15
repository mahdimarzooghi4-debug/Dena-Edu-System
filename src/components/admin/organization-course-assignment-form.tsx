"use client";
import { useRef, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { z } from "zod";

export function OrganizationCourseAssignmentForm({ assignmentId }: { assignmentId?: string }) {
  const router = useRouter();
  const locked = useRef(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [result, setResult] = useState("");
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (locked.current) return;
    const form = event.currentTarget;
    const fields = new FormData(form);
    const organization = z.uuid().safeParse(String(fields.get("organizationId") ?? "").trim());
    const course = z.uuid().safeParse(String(fields.get("courseId") ?? "").trim());
    setError("");
    setResult("");
    if (fields.get("confirm") !== "on" || (!assignmentId && (!organization.success || !course.success))) {
      setError("برای ثبت، شناسه‌های معتبر و تأیید صریح لازم است.");
      return;
    }
    locked.current = true;
    setBusy(true);
    try {
      const response = await fetch("/api/admin/organization-course-assignments", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(assignmentId ? { action: "revoke", assignmentId } :
          { action: "assign", organizationId: organization.data, courseId: course.data }),
      });
      const parsed = response.ok ? z.object({ id: z.uuid() }).safeParse(await response.json()) : null;
      if (!parsed?.success || (assignmentId && parsed.data.id !== assignmentId)) {
        setError("تخصیص تأیید نشد. دسترسی، شناسهٔ سازمان یا وضعیت انتشار دوره را بررسی کنید.");
        return;
      }
      setResult(assignmentId ? "تخصیص لغو شد." : "دوره به سازمان تخصیص یافت.");
      form.reset();
      router.refresh();
    } catch {
      setError("پاسخ قطعی دریافت نشد؛ فهرست را پیش از تکرار بررسی کنید.");
    } finally {
      locked.current = false;
      setBusy(false);
    }
  }

  return <form className="space-y-3" onSubmit={submit}>
    <fieldset className="space-y-3" disabled={busy}>
      {!assignmentId && <>
        <label className="block text-sm">شناسهٔ سازمان <input name="organizationId" dir="ltr" maxLength={36} required className="block w-full rounded-lg border border-dena-border px-3 py-2" /></label>
        <label className="block text-sm">شناسهٔ دورهٔ منتشرشده <input name="courseId" dir="ltr" maxLength={36} required className="block w-full rounded-lg border border-dena-border px-3 py-2" /></label>
      </>}
      <label className="flex items-center gap-2 text-sm"><input name="confirm" type="checkbox" required />
        {assignmentId ? "لغو همین تخصیص را تأیید می‌کنم." : "تخصیص همین دوره به همین سازمان را تأیید می‌کنم."}
      </label>
      <button className="rounded-lg bg-dena-brand px-3 py-2 text-sm font-bold text-white disabled:opacity-60">
        {busy ? "در حال ثبت…" : assignmentId ? "لغو تخصیص" : "ثبت تخصیص دوره"}
      </button>
    </fieldset>
    {error && <p className="text-sm text-red-700" role="alert">{error}</p>}
    {result && <p className="text-sm" role="status">{result}</p>}
  </form>;
}
