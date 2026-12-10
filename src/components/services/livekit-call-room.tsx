"use client";

import { ConnectionState, Room, RoomEvent, VideoPresets } from "livekit-client";
import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { CallRoomAttempt } from "./call-room-attempt";
import { classifyCallEnd, serviceCallEndRequest, type CallRoomRole } from "./call-room-end";

type Props = { callId: string; role: CallRoomRole; status: "started" | "ended" };

export function LiveKitCallRoom({ callId, role, status }: Props) {
  const router = useRouter();
  const mounted = useRef(false);
  const recoveryOnly = status === "ended";
  const attemptRef = useRef<CallRoomAttempt<Room> | null>(null);
  const localRef = useRef<HTMLDivElement>(null);
  const remoteRef = useRef<HTMLDivElement>(null);
  const [confirmed, setConfirmed] = useState(false);
  const [connected, setConnected] = useState(false);
  const [busy, setBusy] = useState(false);
  const [endConfirm, setEndConfirm] = useState(false);
  const [endState, setEndState] = useState<"idle" | "pending" | "ended">("idle");
  const endInFlight = useRef(false);
  const [microphoneEnabled, setMicrophoneEnabled] = useState(false);
  const [cameraEnabled, setCameraEnabled] = useState(false);
  const [audioOnly, setAudioOnly] = useState(false);
  const [connectionLabel, setConnectionLabel] = useState(recoveryOnly ? "پایان جلسه ثبت شده است؛ وضعیت بستن اتاق جداگانه است." : "آمادهٔ ورود");
  const [connectedAt, setConnectedAt] = useState<number | null>(null);
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [message, setMessage] = useState("");

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      const attempt = attemptRef.current;
      attemptRef.current = null;
      attempt?.cancel();
    };
  }, []);

  useEffect(() => {
    if (!connectedAt) return;
    const update = () => setElapsedSeconds(Math.max(0, Math.floor((Date.now() - connectedAt) / 1000)));
    update();
    const timer = window.setInterval(update, 1000);
    return () => window.clearInterval(timer);
  }, [connectedAt]);

  function attachLocalVideo(room: Room) {
    for (const publication of room.localParticipant.videoTrackPublications.values()) {
      publication.track?.detach().forEach((element) => element.remove());
    }
    localRef.current?.replaceChildren();
    for (const publication of room.localParticipant.videoTrackPublications.values()) {
      if (!publication.track || publication.isMuted || !localRef.current) continue;
      const element = publication.track.attach() as HTMLVideoElement;
      element.className = "max-h-72 max-w-full rounded-xl bg-black object-contain";
      element.muted = true;
      element.playsInline = true;
      localRef.current.appendChild(element);
    }
  }

  function formatElapsed(seconds: number) {
    return `${Math.floor(seconds / 60).toString().padStart(2, "0")}:${(seconds % 60).toString().padStart(2, "0")}`;
  }

  async function join() {
    if (recoveryOnly || !confirmed || busy || connected || endState !== "idle" || endInFlight.current || attemptRef.current?.active) return;
    const attempt = new CallRoomAttempt<Room>((room) => {
      // Stop any tracks that resolved after cancellation as well as closing the room.
      for (const publication of room.localParticipant.trackPublications.values()) {
        publication.track?.detach().forEach((element) => element.remove());
        publication.track?.stop();
      }
      void room.disconnect().catch(() => undefined);
    });
    attemptRef.current = attempt;
    const ownsAttempt = () => attemptRef.current === attempt;
    const current = () => ownsAttempt() && attempt.active;
    setBusy(true);
    setMessage("");
    setMicrophoneEnabled(false);
    setCameraEnabled(false);
    setConnectedAt(null);
    setElapsedSeconds(0);
    setEndConfirm(false);
    let cameraFallback = false;
    try {
      const response = await attempt.step(() => fetch(`/api/service-calls/${encodeURIComponent(callId)}/token`, {
        method: "POST",
        credentials: "same-origin",
        cache: "no-store",
        signal: attempt.signal,
        headers: { "Content-Type": "application/json" },
        body: "{}",
      }));
      if (!current()) return;
      if (!response.ok) {
        setMessage(response.status === 503
          ? "سرویس تماس هنوز برای این محیط تنظیم نشده است."
          : "ورود به جلسه مجاز نیست؛ وضعیت پرداخت، رضایت و شروع جلسه را بررسی کنید.");
        attempt.cancel();
        return;
      }
      const credentials = await attempt.step(() => response.json()) as { url: string; token: string };
      if (!current()) return;
      const room = new Room({
        adaptiveStream: true,
        dynacast: true,
        videoCaptureDefaults: { resolution: VideoPresets.h360.resolution },
      });
      attempt.setRoom(room);
      room.on(RoomEvent.TrackSubscribed, (track) => {
        if (!current() || !remoteRef.current) return;
        const element = track.attach();
        element.className = "max-h-72 max-w-full rounded-xl bg-black object-contain";
        remoteRef.current.appendChild(element);
      });
      room.on(RoomEvent.TrackUnsubscribed, (track) => {
        track.detach().forEach((element) => element.remove());
      });
      room.on(RoomEvent.Reconnecting, () => { if (current()) setConnectionLabel("در حال اتصال مجدد…"); });
      room.on(RoomEvent.Reconnected, () => { if (current()) setConnectionLabel("متصل"); });
      room.on(RoomEvent.ConnectionStateChanged, (state) => {
        if (!current()) return;
        if (state === ConnectionState.Connected) setConnectionLabel("متصل");
        if (state === ConnectionState.Disconnected) setConnectionLabel("ارتباط قطع شد");
      });
      room.on(RoomEvent.Disconnected, () => {
        if (!current()) return;
        attempt.cancel();
        setConnected(false);
        setMicrophoneEnabled(false);
        setCameraEnabled(false);
        setConnectedAt(null);
        setElapsedSeconds(0);
        setConnectionLabel("ارتباط قطع شد");
        localRef.current?.replaceChildren();
        remoteRef.current?.replaceChildren();
      });
      await attempt.step(() => room.connect(credentials.url, credentials.token));
      if (!current()) return;
      await attempt.step(() => room.localParticipant.setMicrophoneEnabled(true));
      if (!current()) return;
      setMicrophoneEnabled(true);
      if (!audioOnly) {
        try {
          await attempt.step(() => room.localParticipant.setCameraEnabled(true, {
            resolution: VideoPresets.h360.resolution,
          }));
          if (!current()) return;
          setCameraEnabled(true);
          attachLocalVideo(room);
        } catch {
          if (!current()) return;
          setCameraEnabled(false);
          cameraFallback = true;
        }
      }
      if (!current()) return;
      setConnected(true);
      setConnectedAt(Date.now());
      setConnectionLabel("متصل");
      setMessage(cameraFallback
        ? "دوربین در دسترس نبود؛ جلسه با صدا ادامه پیدا می‌کند."
        : audioOnly ? "با صدا به جلسه متصل شدید." : "به جلسه متصل شدید.");
    } catch {
      if (!current()) return;
      attempt.cancel();
      localRef.current?.replaceChildren();
      remoteRef.current?.replaceChildren();
      setConnected(false);
      setMicrophoneEnabled(false);
      setCameraEnabled(false);
      setConnectedAt(null);
      setElapsedSeconds(0);
      setConnectionLabel("اتصال برقرار نشد");
      setMessage("اتصال برقرار نشد یا اجازهٔ میکروفن داده نشد؛ مجوز مرورگر و شبکه را بررسی کنید. می‌توانید جلسه را فقط با صدا امتحان کنید.");
    } finally {
      if (ownsAttempt()) setBusy(false);
    }
  }

  async function endCall() {
    const attempt = attemptRef.current;
    if (busy || endInFlight.current || endState === "ended") return;
    if (!recoveryOnly && endState === "idle" && !endConfirm) return;
    const current = () => mounted.current && attemptRef.current === attempt;
    endInFlight.current = true;
    setEndState("pending");
    setEndConfirm(false);
    setBusy(true);
    setMessage("");
    // User confirmed ending: stop local media immediately, independently of
    // whether the server acknowledges the end or closes the remote room.
    attempt?.cancel();
    localRef.current?.replaceChildren();
    remoteRef.current?.replaceChildren();
    setConnected(false);
    setMicrophoneEnabled(false);
    setCameraEnabled(false);
    setConnectedAt(null);
    setElapsedSeconds(0);
    setConnectionLabel("ارتباط محلی برقرار نیست؛ در انتظار تأیید پایان جلسه");
    try {
      const request = serviceCallEndRequest(callId, role);
      const response = await fetch(request.url, {
        method: "POST",
        credentials: "same-origin",
        cache: "no-store",
        headers: { "Content-Type": "application/json" },
        body: request.body,
      });
      const body: unknown = await response.json().catch(() => null);
      if (!current()) return;
      const result = classifyCallEnd(response.status, body, callId);
      if (result !== "confirmed") {
        setMessage(result === "media_shutdown_failed"
          ? "پایان تماس ثبت شد، اما بستن اتاق تماس تأیید نشد. دوباره تلاش کنید."
          : "پایان جلسه در سرور تأیید نشد؛ ارتباط محلی قطع است. دوباره تلاش کنید.");
        return;
      }
      setEndState("ended");
      setConnectionLabel("جلسه پایان یافت");
      setMessage("پایان جلسه از سرور تأیید شد.");
      if (!recoveryOnly) router.refresh();
    } catch {
      if (current()) setMessage("ارتباط محلی قطع است؛ نتیجه پایان جلسه در سرور نامشخص است. دوباره تلاش کنید.");
    } finally {
      endInFlight.current = false;
      if (current()) setBusy(false);
    }
  }

  async function toggleMicrophone() {
    const attempt = attemptRef.current;
    const room = attempt?.room;
    if (!attempt?.active || !room || busy) return;
    const current = () => attemptRef.current === attempt && attempt.active;
    setBusy(true);
    try {
      await attempt.step(() => room.localParticipant.setMicrophoneEnabled(!microphoneEnabled));
      if (!current()) return;
      setMicrophoneEnabled(!microphoneEnabled);
      setMessage(!microphoneEnabled ? "میکروفن روشن شد." : "میکروفن خاموش شد.");
    } catch {
      if (current()) setMessage("تغییر وضعیت میکروفن انجام نشد؛ مجوز مرورگر را بررسی کنید.");
    } finally {
      if (attemptRef.current === attempt) setBusy(false);
    }
  }

  async function toggleCamera() {
    const attempt = attemptRef.current;
    const room = attempt?.room;
    if (!attempt?.active || !room || busy) return;
    const current = () => attemptRef.current === attempt && attempt.active;
    setBusy(true);
    try {
      await attempt.step(() => room.localParticipant.setCameraEnabled(!cameraEnabled, {
        resolution: VideoPresets.h360.resolution,
      }));
      if (!current()) return;
      setCameraEnabled(!cameraEnabled);
      attachLocalVideo(room);
      setMessage(!cameraEnabled ? "دوربین روشن شد." : "دوربین خاموش شد.");
    } catch {
      if (current()) setMessage("تغییر وضعیت دوربین انجام نشد؛ دستگاه و مجوز مرورگر را بررسی کنید.");
    } finally {
      if (attemptRef.current === attempt) setBusy(false);
    }
  }

  if (recoveryOnly) return <section aria-label="بازیابی پایان جلسه" className="space-y-2 rounded-lg border border-dena-line p-3">
    <p className="text-sm text-dena-muted" aria-live="polite">{connectionLabel}</p>
    {endState !== "ended" && <button type="button" disabled={busy} onClick={() => void endCall()}
      className="min-h-10 rounded-lg border border-dena-line px-3 py-2 text-sm font-bold text-dena-deep disabled:opacity-50">
      {busy ? "در حال تأیید پایان جلسه…" : "تلاش مجدد برای بستن اتاق"}
    </button>}
    {message && <p role="status" className="text-sm text-dena-muted">{message}</p>}
  </section>;

  return <section aria-label="تماس زندهٔ جلسه" className="space-y-3 rounded-xl border border-dena-lavender p-4">
    <h5 className="font-bold text-dena-deep">تماس زنده</h5>
    {!connected && endState === "idle" && <label className="flex items-start gap-2 text-sm leading-7 text-dena-muted">
      <input type="checkbox" checked={confirmed} disabled={busy} onChange={(event) => setConfirmed(event.target.checked)}
        className="mt-2 size-4 accent-dena-brand" />
      <span>می‌دانم با ورود به جلسه، صدا و در صورت روشن‌بودن دوربین، تصویرم برای افراد حاضر در اتاق پخش می‌شود.</span>
    </label>}
    {!connected && endState === "idle" && <label className="flex items-center gap-2 text-sm text-dena-deep">
      <input type="checkbox" checked={audioOnly} onChange={(event) => setAudioOnly(event.target.checked)}
        disabled={busy} className="size-4 accent-dena-brand" />
      <span>ورود فقط با صدا</span>
    </label>}
    <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-dena-bg px-3 py-2 text-sm" aria-live="polite">
      <span className="font-bold text-dena-deep">{connectionLabel}</span>
      {connected && <span dir="ltr" className="font-mono text-dena-muted">{formatElapsed(elapsedSeconds)}</span>}
    </div>
    <div className="grid gap-3 sm:grid-cols-2" aria-live="polite">
      <div ref={localRef} aria-label="تصویر شما" className="flex min-h-24 flex-wrap gap-2" />
      <div ref={remoteRef} aria-label="تصویر افراد حاضر در جلسه" className="flex min-h-24 flex-wrap gap-2" />
    </div>
    <div className="flex flex-wrap gap-2">
      {endState === "pending" ? <button type="button" onClick={() => void endCall()} disabled={busy}
        className="min-h-11 rounded-lg bg-red-700 px-4 py-2 text-sm font-bold text-white disabled:opacity-50">
        {busy ? "در حال تأیید پایان جلسه…" : "تلاش مجدد برای پایان جلسه"}
      </button> : endState === "ended" ? null : !connected ? <button type="button" onClick={() => void join()} disabled={!confirmed || busy}
        className="min-h-11 rounded-lg bg-dena-brand px-4 py-2 text-sm font-bold text-white disabled:opacity-50">
        {busy ? "در حال اتصال…" : audioOnly ? "ورود به جلسه با صدا" : "ورود به جلسه"}
      </button> : <>
        <button type="button" onClick={() => void toggleMicrophone()} disabled={busy}
          aria-label={microphoneEnabled ? "خاموش‌کردن میکروفن" : "روشن‌کردن میکروفن"}
          aria-pressed={microphoneEnabled}
          className="min-h-11 rounded-lg border border-dena-line px-4 py-2 text-sm font-bold text-dena-deep disabled:opacity-50">
          {microphoneEnabled ? "خاموش‌کردن میکروفن" : "روشن‌کردن میکروفن"}
        </button>
        <button type="button" onClick={() => void toggleCamera()} disabled={busy}
          aria-label={cameraEnabled ? "خاموش‌کردن دوربین" : "روشن‌کردن دوربین"}
          aria-pressed={cameraEnabled}
          className="min-h-11 rounded-lg border border-dena-line px-4 py-2 text-sm font-bold text-dena-deep disabled:opacity-50">
          {cameraEnabled ? "خاموش‌کردن دوربین" : "روشن‌کردن دوربین"}
        </button>
      </>}
      {endState === "idle" && <button type="button" disabled={busy} onClick={() => setEndConfirm(true)}
        className="min-h-11 rounded-lg border border-dena-line px-4 py-2 text-sm font-bold text-dena-deep disabled:opacity-50">
        پایان جلسه
      </button>}
    </div>
    {endState === "idle" && endConfirm && <div role="alertdialog" aria-labelledby={`end-call-title-${callId}`}
      aria-describedby={`end-call-description-${callId}`} className="space-y-3 rounded-xl border border-amber-300 bg-amber-50 p-4">
      <h6 id={`end-call-title-${callId}`} className="font-bold text-dena-deep">پایان جلسه برای هر دو نفر؟</h6>
      <p id={`end-call-description-${callId}`} className="text-sm leading-6 text-dena-muted">
        با تأیید، تماس برای شما و مشاور بسته می‌شود. پیام‌ها و اطلاعات درخواست خدمت باقی می‌مانند.
      </p>
      <div className="flex flex-wrap gap-2">
        <button type="button" onClick={() => setEndConfirm(false)} disabled={busy}
          className="min-h-10 rounded-lg border border-dena-line bg-white px-4 py-2 text-sm font-bold text-dena-deep disabled:opacity-50">
          بازگشت به جلسه
        </button>
        <button type="button" onClick={() => void endCall()} disabled={busy}
          className="min-h-10 rounded-lg bg-red-700 px-4 py-2 text-sm font-bold text-white disabled:opacity-50">
          {busy ? "در حال پایان جلسه…" : "تأیید پایان جلسه"}
        </button>
      </div>
    </div>}
    {message && <p role="status" className="text-sm leading-6 text-dena-muted">{message}</p>}
    <p className="text-xs leading-6 text-dena-muted">این رابط ضبط جلسه یا اشتراک‌گذاری صفحه را فعال نمی‌کند.</p>
  </section>;
}
