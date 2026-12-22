"use client";

import { CircleCheck, X } from "lucide-react";
import Link from "next/link";
import { useEffect, useSyncExternalStore } from "react";

type Message = { text: string; link?: { href: string; label: string } };

let current: Message | null = null;
const listeners = new Set<() => void>();
const watch = (listener: () => void) => {
  listeners.add(listener);
  return () => void listeners.delete(listener);
};

/** Affiche un message de réussite, qui reste visible même si la page change. */
export function showToast(message: Message | null) {
  current = message;
  listeners.forEach((listener) => listener());
}

const VISIBLE_FOR = 7_000;

/** À placer une seule fois, dans la structure commune des pages. */
export function Toaster() {
  const message = useSyncExternalStore(watch, () => current, () => null);
  useEffect(() => {
    if (!message) return;
    const timer = setTimeout(() => showToast(null), VISIBLE_FOR);
    return () => clearTimeout(timer);
  }, [message]);
  return (
    <div role="status" className="pointer-events-none fixed inset-x-3 bottom-[calc(4.75rem+env(safe-area-inset-bottom))] z-30 mx-auto max-w-md lg:bottom-8">
      {message && (
        <div className="animate-rise pointer-events-auto flex items-center gap-3 rounded-2xl border border-accent bg-surface py-1.5 pl-4 pr-1.5 shadow-2xl">
          <CircleCheck className="size-6 shrink-0 text-emerald" aria-hidden />
          <p className="min-w-0 flex-1 py-1.5 text-sm font-semibold">{message.text}</p>
          {message.link && (
            <Link href={message.link.href} onClick={() => showToast(null)} className="inline-flex min-h-11 items-center px-2 text-sm font-semibold text-accent">
              {message.link.label}
            </Link>
          )}
          <button type="button" aria-label="Fermer le message" onClick={() => showToast(null)} className="grid size-11 shrink-0 place-items-center rounded-full text-muted">
            <X className="size-5" aria-hidden />
          </button>
        </div>
      )}
    </div>
  );
}
