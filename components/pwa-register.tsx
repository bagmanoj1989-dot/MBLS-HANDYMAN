"use client";

import { useEffect } from "react";

/** Registers the PWA service worker after hydration (production only). */
export function PwaRegister() {
  useEffect(() => {
    if (typeof window === "undefined") return;
    if (!("serviceWorker" in navigator)) return;
    if (process.env.NODE_ENV !== "production") return;

    const timer = window.setTimeout(() => {
      navigator.serviceWorker.register("/sw.js").catch(() => {
        /* offline support is optional; ignore registration failures */
      });
    }, 1200);

    return () => window.clearTimeout(timer);
  }, []);

  return null;
}
