"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";

type InstallPrompt = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: "accepted" | "dismissed" }> };

function subscribeStandalone(onChange: () => void) {
  const media = window.matchMedia("(display-mode: standalone)");
  media.addEventListener("change", onChange);
  return () => media.removeEventListener("change", onChange);
}

function getStandalone() {
  return window.matchMedia("(display-mode: standalone)").matches;
}

function getServerStandalone() {
  return false;
}

export function InstallButton() {
  const standalone = useSyncExternalStore(subscribeStandalone, getStandalone, getServerStandalone);
  const [prompt, setPrompt] = useState<InstallPrompt | null>(null);
  const [installed, setInstalled] = useState(false);
  const [busy, setBusy] = useState(false);
  const pending = useRef(false);
  useEffect(() => {
    const onPrompt = (event: Event) => { event.preventDefault(); setPrompt(event as InstallPrompt); };
    const onInstalled = () => { setInstalled(true); setPrompt(null); };
    window.addEventListener("beforeinstallprompt", onPrompt);
    window.addEventListener("appinstalled", onInstalled);
    return () => {
      window.removeEventListener("beforeinstallprompt", onPrompt);
      window.removeEventListener("appinstalled", onInstalled);
    };
  }, []);
  async function install() {
    if (!prompt || pending.current) return;
    pending.current = true; setBusy(true);
    try { await prompt.prompt(); await prompt.userChoice; }
    catch { /* Browser instructions remain available. */ }
    finally { setPrompt(null); pending.current = false; setBusy(false); }
  }
  return <div className="space-y-3">
    {installed || standalone ? <p role="status" className="text-sm font-bold text-emerald-700">نسخه نمایشی در حالت نصب‌شده باز شده است.</p>
      : prompt ? <button type="button" disabled={busy} onClick={() => void install()} className="min-h-12 rounded-xl bg-dena-brand px-6 py-3 text-sm font-bold text-white">نصب نسخه نمایشی روی دستگاه</button> : null}
    <p className="text-sm leading-8 text-dena-muted">در مرورگر اندروید، منوی مرورگر را باز کنید و «نصب برنامه» یا «افزودن به صفحهٔ اصلی» را بزنید. در آیفون، گزینهٔ Add to Home Screen در منوی اشتراک‌گذاری است. پشتیبانی از نصب به مرورگر و دستگاه بستگی دارد.</p>
  </div>;
}
