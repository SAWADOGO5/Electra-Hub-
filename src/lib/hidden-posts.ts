"use client";

import { useSyncExternalStore } from "react";

/** Publications masquées avec la croix : retenues sur cet appareil seulement, rien n'est envoyé. */
const KEY = "velora-masquees";
const MAX = 300;
const CHANGED = "velora-masquees-change";

function read(): string {
  try {
    return localStorage.getItem(KEY) ?? "";
  } catch {
    return ""; // stockage refusé par le navigateur
  }
}

export function setPostHidden(id: string, hidden: boolean) {
  const others = read().split(",").filter((v) => v && v !== id);
  try {
    localStorage.setItem(KEY, (hidden ? [...others, id] : others).slice(-MAX).join(","));
  } catch {}
  window.dispatchEvent(new Event(CHANGED));
}

function subscribe(onChange: () => void) {
  window.addEventListener(CHANGED, onChange);
  window.addEventListener("storage", onChange);
  return () => {
    window.removeEventListener(CHANGED, onChange);
    window.removeEventListener("storage", onChange);
  };
}

export function useHiddenPosts(): string[] {
  const value = useSyncExternalStore(subscribe, read, () => "");
  return value ? value.split(",") : [];
}
