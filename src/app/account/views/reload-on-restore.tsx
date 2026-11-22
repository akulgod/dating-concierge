"use client";

import { useEffect } from "react";

// A page restored from the back/forward cache must not show a stale account.
export function ReloadOnRestore() {
  useEffect(() => {
    const f = (e: PageTransitionEvent) => {
      if (e.persisted) location.reload();
    };
    window.addEventListener("pageshow", f);
    return () => window.removeEventListener("pageshow", f);
  }, []);
  return null;
}
