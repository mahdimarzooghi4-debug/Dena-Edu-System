"use client";

import { useEffect } from "react";

export function PwaRegistration() {
  useEffect(() => {
    const path = location.pathname;
    if ((path === "/student-demo" || path.startsWith("/student-demo/")) && "serviceWorker" in navigator) {
      // Only the synthetic showcase is controlled. No operational routes.
      void navigator.serviceWorker.register("/student-demo-sw.js", { scope: "/student-demo", updateViaCache: "none" })
        .catch(() => { /* Online showcase remains usable without install support. */ });
    }
  }, []);
  return null;
}
