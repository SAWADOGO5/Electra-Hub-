"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";

const EVERY = 20_000;

/** Relit la liste de temps en temps, tant qu'elle est à l'écran. */
export function RefreshList() {
  const router = useRouter();
  useEffect(() => {
    const refresh = () => document.visibilityState === "visible" && router.refresh();
    const timer = setInterval(refresh, EVERY);
    document.addEventListener("visibilitychange", refresh);
    navigator.serviceWorker?.addEventListener("message", refresh);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", refresh);
      navigator.serviceWorker?.removeEventListener("message", refresh);
    };
  }, [router]);
  return null;
}
