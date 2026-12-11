"use client";

import { useCallback, useEffect, useState } from "react";
import type { FormEvent } from "react";
import { Card } from "../ui/card";
import { DENA_LEARNING_CONCEPTS } from "../../server/ai-tutor/learning-concepts";

type TranscriptFeedback = {
  feedbackResponses: number | null;
  needsGuidanceResponses: number | null;
};

type ReviewedDraft = {
  jobId: string;
  assetId: string;
  transcript: string;
  reviewedSha256: string;
};

type VideoAsset = {
  assetId: string;
  title: string;
  mediaStatus: "ready" | "withdrawn";
  permissionDecision: "granted" | "revoked" | null;
  changedAt: string | null;
};

export function AiVideoPermissions({
  courseId,
  grantEligible,
}: {
  courseId: string;
  grantEligible: boolean;
}) {
  const [assets, setAssets] = useState<VideoAsset[]>([]);
  const [transcriptChunkCounts, setTranscriptChunkCounts] = useState<Record<string, number>>({});
  const [transcriptConceptIds, setTranscriptConceptIds] = useState<Record<string, string>>({});
  const [transcriptFeedback, setTranscriptFeedback] = useState<Record<string, TranscriptFeedback>>({});
  const [readyDraftJobs, setReadyDraftJobs] = useState<Record<string, string>>({});
  const [reviewDraft, setReviewDraft] = useState<ReviewedDraft | null>(null);
  const [loading, setLoading] = useState(true);
  const [savingAsset, setSavingAsset] = useState<string | null>(null);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  const refresh = useCallback(async () => {
    setReviewDraft(null);
    setReadyDraftJobs({});
    try {
      const response = await fetch(
        `/api/institute/courses/${courseId}/ai-permissions`,
        { cache: "no-store" },
      );
      if (!response.ok) throw new Error("فهرست ویدئوها در دسترس نیست.");
      const body = await response.json() as { assets: VideoAsset[] };
      setAssets(body.assets);
      const transcriptsResponse = await fetch(
        `/api/institute/courses/${courseId}/ai-transcripts`,
        { cache: "no-store" },
      );
      if (!transcriptsResponse.ok) throw new Error("وضعیت رونوشت‌ها در دسترس نیست.");
      const transcriptBody = await transcriptsResponse.json() as {
        assets: Array<{
          assetId: string;
          chunkCount: number;
          conceptId: string | null;
          readyDraftJobId: string | null;
        } & TranscriptFeedback>;
      };
      setReadyDraftJobs(Object.fromEntries(transcriptBody.assets.flatMap((item) =>
        item.readyDraftJobId ? [[item.assetId, item.readyDraftJobId] as const] : [],
      )));
      setTranscriptChunkCounts(Object.fromEntries(
        transcriptBody.assets.map((item) => [item.assetId, item.chunkCount]),
      ));
      setTranscriptConceptIds(Object.fromEntries(transcriptBody.assets
        .filter((item) => item.conceptId)
        .map((item) => [item.assetId, item.conceptId as string])));
      setTranscriptFeedback(Object.fromEntries(transcriptBody.assets.map((item) => [
        item.assetId,
        {
          feedbackResponses: item.feedbackResponses,
          needsGuidanceResponses: item.needsGuidanceResponses,
        },
      ])));
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "خطا در دریافت ویدئوها.");
    } finally {
      setLoading(false);
    }
  }, [courseId]);

  useEffect(() => {
    void Promise.resolve().then(refresh);
  }, [refresh]);

  async function openReview(asset: VideoAsset, jobId: string) {
    setSavingAsset(asset.assetId);
    setReviewDraft(null);
    setError("");
    setMessage("");
    try {
      const response = await fetch(
        `/api/institute/courses/${courseId}/ai-transcripts?jobId=${encodeURIComponent(jobId)}`,
        { cache: "no-store" },
      );
      if (!response.ok) throw new Error("پیش‌نویس یا مجوز فعلی در دسترس نیست.");
      const draft = await response.json() as ReviewedDraft;
      if (draft.jobId !== jobId || draft.assetId !== asset.assetId ||
        typeof draft.transcript !== "string" || !/^[0-9a-f]{64}$/u.test(draft.reviewedSha256)) {
        throw new Error("پیش‌نویس دریافت‌شده معتبر نیست.");
      }
      setReviewDraft(draft);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "دریافت پیش‌نویس انجام نشد.");
    } finally {
      setSavingAsset(null);
    }
  }

  async function publishReview(event: FormEvent<HTMLFormElement>, draft: ReviewedDraft) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    if (form.get("reviewed") !== "yes") return;
    setSavingAsset(draft.assetId);
    setMessage("");
    setError("");
    try {
      const response = await fetch(`/api/institute/courses/${courseId}/ai-transcripts`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "publishReviewedDraft",
          assetId: draft.assetId,
          jobId: draft.jobId,
          reviewedSha256: draft.reviewedSha256,
          conceptId: String(form.get("conceptId") ?? ""),
        }),
      });
      if (!response.ok) {
        if (response.status === 404 || response.status === 409) {
          await refresh();
          throw new Error("پیش‌نویس یا مجوز تغییر کرده است. دوباره بررسی کنید.");
        }
        throw new Error("انتشار رونوشت انجام نشد.");
      }
      setMessage("رونوشت بازبینی‌شده برای معلم هوشمند همین دوره منتشر شد.");
      await refresh();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "انتشار رونوشت انجام نشد.");
    } finally {
      setSavingAsset(null);
    }
  }

  async function submitTranscript(
    event: FormEvent<HTMLFormElement>,
    asset: VideoAsset,
  ) {
    event.preventDefault();
    setSavingAsset(asset.assetId);
    setError("");
    setMessage("");
    const form = new FormData(event.currentTarget);
    try {
      const response = await fetch(
        `/api/institute/courses/${courseId}/ai-transcripts`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            assetId: asset.assetId,
            transcript: String(form.get("transcript") ?? ""),
            conceptId: String(form.get("conceptId") ?? ""),
          }),
        },
      );
      const result = await response.json().catch(() => null) as
        { error?: string; chunkCount?: number } | null;
      if (!response.ok) throw new Error(result?.error ===
        "Course, video, or AI permission unavailable"
        ? "مجوز فعال این ویدئو پیدا نشد."
        : "ثبت رونوشت انجام نشد؛ متن و مجوز را بررسی کنید.");
      setMessage(`رونوشت مبحث‌گذاری شد و به ${result?.chunkCount ?? 0} بخش جست‌وجوپذیر تقسیم شد.`);
      await refresh();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "ثبت رونوشت انجام نشد.");
    } finally {
      setSavingAsset(null);
    }
  }

  async function submit(
    event: FormEvent<HTMLFormElement>,
    asset: VideoAsset,
    decision: "granted" | "revoked",
  ) {
    event.preventDefault();
    setSavingAsset(asset.assetId);
    setError("");
    setMessage("");
    const form = new FormData(event.currentTarget);
    const body = decision === "granted"
      ? {
          decision,
          assetId: asset.assetId,
          requestId: crypto.randomUUID(),
          rightsReviewRef: String(form.get("rightsReviewRef") ?? "").trim(),
        }
      : {
          decision,
          assetId: asset.assetId,
          requestId: crypto.randomUUID(),
          reason: String(form.get("reason") ?? "").trim(),
        };
    try {
      const response = await fetch(
        `/api/institute/courses/${courseId}/ai-permissions`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body),
        },
      );
      if (!response.ok) {
        const result = await response.json().catch(() => null) as
          { error?: string } | null;
        throw new Error(result?.error === "Course or video unavailable"
          ? "این ویدئو برای ثبت مجوز آماده نیست."
          : "ثبت تصمیم انجام نشد. دوباره بررسی کنید.");
      }
      setMessage(decision === "granted"
        ? "ارجاع بازبینی ثبت شد؛ این ثبت، اثبات حقوق یا مجوز قانونی نیست."
        : "لغو مجوز ثبت شد و منبع از فهرست مجاز دانش‌آموزان خارج شد.");
      await refresh();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "ثبت تصمیم انجام نشد.");
    } finally {
      setSavingAsset(null);
    }
  }

  return (
    <section aria-labelledby="ai-video-permission-title" className="space-y-4">
      <div>
        <h2 id="ai-video-permission-title" className="text-xl font-extrabold">
          مجوز استفاده از ویدئو برای معلم هوشمند
        </h2>
        <p className="mt-2 text-sm leading-8 text-dena-muted">
          فقط ویدئوهای آماده و متعلق به همین مؤسسه قابل تأیید هستند.
          ارجاع ثبت‌شده به پروندهٔ بازبینی اشاره می‌کند و دنا اعتبار حقوقی آن را بررسی نمی‌کند.
          نبود مجوز یا ثبت لغو، دسترسی AI به ویدئو را می‌بندد.
        </p>
      </div>

      {message && <p role="status" className="rounded-xl bg-emerald-50 p-4 text-sm leading-7 text-emerald-800">{message}</p>}
      {error && <p role="alert" className="rounded-xl bg-red-50 p-4 text-sm leading-7 text-red-800">{error}</p>}
      {loading ? (
        <Card className="p-5 text-sm text-dena-muted">در حال دریافت فهرست ویدئوها…</Card>
      ) : assets.length === 0 ? (
        <Card className="p-5 text-sm leading-7 text-dena-muted">
          هنوز ویدئویی برای این دوره ثبت نشده است.
        </Card>
      ) : (
        <div className="space-y-3">
          {assets.map((asset) => {
            const granted = asset.permissionDecision === "granted";
            const saving = savingAsset === asset.assetId;
            const pendingJob = readyDraftJobs[asset.assetId];
            const draft = reviewDraft?.jobId === pendingJob ? reviewDraft : null;
            return (
              <Card key={asset.assetId} className="space-y-4 rounded-2xl p-5">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h3 className="font-bold">{asset.title}</h3>
                    <p className="mt-1 text-xs text-dena-muted">
                      {asset.mediaStatus === "ready" ? "ویدئوی آماده" : "ویدئو لغو یا خارج شده"}
                      {" · "}
                      {granted ? "مجوز ثبت شده" :
                        asset.permissionDecision === "revoked" ? "مجوز لغوشده" : "بدون مجوز"}
                    </p>
                  </div>
                  {granted && (
                    <form onSubmit={(event) => void submit(event, asset, "revoked")}
                      className="flex flex-wrap items-end gap-2">
                      <label className="sr-only" htmlFor={`revoke-${asset.assetId}`}>
                        دلیل لغو مجوز
                      </label>
                      <input id={`revoke-${asset.assetId}`} name="reason"
                        required minLength={3} maxLength={500}
                        placeholder="دلیل لغو"
                        className="min-h-10 rounded-lg border border-dena-border px-3 text-sm"
                      />
                      <button disabled={saving}
                        className="min-h-10 rounded-lg bg-red-700 px-4 text-sm font-bold text-white disabled:opacity-60">
                        {saving ? "در حال ثبت…" : "لغو مجوز"}
                      </button>
                    </form>
                  )}
                </div>

                {!granted && asset.mediaStatus === "ready" && grantEligible && (
                  <form onSubmit={(event) => void submit(event, asset, "granted")}
                    className="flex flex-col gap-3 sm:flex-row sm:items-end">
                    <div className="flex-1">
                      <label htmlFor={`review-${asset.assetId}`}
                        className="mb-1 block text-xs font-bold text-dena-muted">
                        شناسهٔ ارجاع پروندهٔ بازبینی مجوز
                      </label>
                      <input id={`review-${asset.assetId}`} name="rightsReviewRef"
                        required minLength={8} maxLength={200}
                        className="min-h-11 w-full rounded-lg border border-dena-border px-3 text-sm"
                        placeholder="مثلاً شناسهٔ پروندهٔ داخلی مؤسسه"
                      />
                    </div>
                    <button disabled={saving}
                      className="min-h-11 rounded-lg bg-dena-brand px-4 text-sm font-bold text-white disabled:opacity-60">
                      {saving ? "در حال ثبت…" : "ثبت ارجاع بازبینی"}
                    </button>
                  </form>
                )}

                {granted && asset.mediaStatus === "ready" && pendingJob && (
                  <div className="space-y-3 rounded-xl border border-dena-border p-4">
                    <h4 className="font-bold">پیش‌نویس رونوشت ویدئو</h4>
                    {!draft ? (
                      <button type="button" disabled={savingAsset !== null}
                        onClick={() => void openReview(asset, pendingJob)}
                        className="min-h-10 rounded-lg border border-dena-border px-4 text-sm font-bold disabled:opacity-60">
                        مشاهدهٔ پیش‌نویس
                      </button>
                    ) : (
                      <form key={draft.jobId} onSubmit={(event) => void publishReview(event, draft)}
                        className="space-y-3">
                        <p className="max-h-64 overflow-auto whitespace-pre-wrap break-words rounded-lg bg-dena-bg p-3 text-sm leading-7">
                          {draft.transcript}
                        </p>
                        <label className="block text-xs font-bold text-dena-muted">
                          مبحث پیش‌نویس
                          <select name="conceptId" required defaultValue={transcriptConceptIds[asset.assetId] ?? ""}
                            className="mt-2 block min-h-11 w-full rounded-lg border border-dena-border bg-white px-3 text-sm">
                            <option value="" disabled>مبحث را انتخاب کنید</option>
                            {DENA_LEARNING_CONCEPTS.map((concept) => <option key={concept.id} value={concept.id}>{concept.label}</option>)}
                          </select>
                        </label>
                        <label className="flex items-center gap-2 text-sm">
                          <input type="checkbox" name="reviewed" value="yes" required />
                          متن را خواندم و برای معلم همین دوره تأیید می‌کنم.
                        </label>
                        {Boolean(transcriptChunkCounts[asset.assetId]) && (
                          <p className="text-sm text-dena-muted">رونوشت منتشرشدهٔ فعلی جایگزین می‌شود.</p>
                        )}
                        <div className="flex flex-wrap gap-2">
                          <button disabled={savingAsset !== null}
                            className="min-h-10 rounded-lg bg-dena-brand px-4 text-sm font-bold text-white disabled:opacity-60">
                            انتشار رونوشت بازبینی‌شده
                          </button>
                          <button type="button" onClick={() => setReviewDraft(null)}
                            className="min-h-10 rounded-lg border border-dena-border px-4 text-sm">
                            بستن پیش‌نویس
                          </button>
                        </div>
                      </form>
                    )}
                  </div>
                )}

                {granted && asset.mediaStatus === "ready" && (
                  <form onSubmit={(event) => void submitTranscript(event, asset)}
                    className="space-y-3 rounded-xl bg-dena-bg p-4">
                    <div>
                      <h4 className="font-bold">رونوشت آموزشی ویدئو</h4>
                      <p className="mt-1 text-xs leading-6 text-dena-muted">
                        متن را از منبع مجاز وارد کنید. رونوشت منتشرشده در پاسخ‌ها به صورت نقل‌قول قابل جست‌وجو می‌شود.
                        {transcriptChunkCounts[asset.assetId]
                          ? ` ${transcriptChunkCounts[asset.assetId]} بخش ثبت‌شده · ${DENA_LEARNING_CONCEPTS.find((concept) => concept.id === transcriptConceptIds[asset.assetId])?.label ?? "مبحث نامشخص"}.`
                          : " هنوز رونوشت ثبت نشده است."}
                      </p>
                      {transcriptFeedback[asset.assetId]?.feedbackResponses !== null &&
                        transcriptFeedback[asset.assetId]?.feedbackResponses !== undefined && (
                          <p className="mt-2 rounded-lg border border-dena-border bg-white p-3 text-xs leading-6 text-dena-muted">
                            گزارش تجمیعی بازخورد: از {transcriptFeedback[asset.assetId].feedbackResponses!.toLocaleString("fa-IR")} پاسخ،
                            {" "}{transcriptFeedback[asset.assetId].needsGuidanceResponses!.toLocaleString("fa-IR")} مورد نیاز به راهنمایی بیشتر داشته‌اند.
                            هویت و متن دانش‌آموزان نمایش داده نمی‌شود.
                          </p>
                        )}
                    </div>
                    <label className="block text-xs font-bold text-dena-muted">
                      مبحث آموزشی
                      <select name="conceptId" required defaultValue={transcriptConceptIds[asset.assetId] ?? ""}
                        className="mt-2 block min-h-11 w-full rounded-lg border border-dena-border bg-white px-3 text-sm font-normal">
                        <option value="" disabled>مبحث را انتخاب کنید</option>
                        {DENA_LEARNING_CONCEPTS.map((concept) => <option key={concept.id} value={concept.id}>{concept.label}</option>)}
                      </select>
                    </label>
                    <label className="block text-xs font-bold text-dena-muted">
                      متن رونوشت (۸۰ تا ۲۰٬۰۰۰ نویسه)
                      <textarea name="transcript" required minLength={80} maxLength={20000}
                        className="mt-2 min-h-36 w-full rounded-lg border border-dena-border bg-white p-3 text-sm font-normal leading-7"
                        placeholder="بخش پیاده‌سازی‌شدهٔ درس را وارد کنید…"
                      />
                    </label>
                    <button disabled={saving}
                      className="min-h-10 rounded-lg bg-dena-brand px-4 text-sm font-bold text-white disabled:opacity-60">
                      {saving ? "در حال ثبت…" : "جایگزینی رونوشت"}
                    </button>
                  </form>
                )}

                {!grantEligible && !granted && (
                  <p className="rounded-lg bg-dena-bg p-3 text-xs leading-7 text-dena-muted">
                    این ویدئو متعلق به ارائه‌دهنده یا مدرس مستقلِ بدون نظارت فعال شماست؛ مجوز پردازش AI برای آن قابل ثبت نیست.
                  </p>
                )}
              </Card>
            );
          })}
        </div>
      )}
    </section>
  );
}
