"use client";

import { useEffect, type RefObject } from "react";

const done = new Set<string>();
let waiting: string[] = [];
let timer: ReturnType<typeof setTimeout> | undefined;

function send() {
  clearTimeout(timer);
  timer = undefined;
  if (!waiting.length) return;
  // Part même si la page se ferme. Un échec est sans gravité : la vue n'est pas comptée.
  navigator.sendBeacon("/vues", JSON.stringify(waiting.splice(0, 50)));
}

/** Les vues partent groupées, pour économiser le forfait. */
export function markPostSeen(id: string) {
  if (done.has(id)) return;
  done.add(id);
  waiting = [...waiting, id];
  timer ??= setTimeout(send, 4000);
}
if (typeof window !== "undefined") window.addEventListener("pagehide", send);

/** Compte une publication restée une seconde à l'écran. */
export function usePostSeen(box: RefObject<HTMLElement | null>, id: string, enabled: boolean) {
  useEffect(() => {
    if (!enabled || done.has(id)) return;
    let wait: ReturnType<typeof setTimeout> | undefined;
    const observer = new IntersectionObserver(
      ([entry]) => {
        // Une publication plus haute que l'écran compte dès qu'elle en occupe 40 %.
        const visible = entry!.intersectionRatio >= 0.4 || entry!.intersectionRect.height >= innerHeight * 0.4;
        if (!visible) {
          clearTimeout(wait);
          wait = undefined;
        } else {
          wait ??= setTimeout(() => {
            observer.disconnect();
            markPostSeen(id);
          }, 1000);
        }
      },
      { threshold: [0, 0.1, 0.2, 0.3, 0.4, 0.6, 0.8] },
    );
    observer.observe(box.current!);
    return () => {
      clearTimeout(wait);
      observer.disconnect();
    };
  }, [box, id, enabled]);
}
