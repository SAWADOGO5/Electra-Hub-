"use client";

import { useEffect, useRef, type ReactNode } from "react";
import { recordSponsoredView } from "@/actions/promotion";

/** Signale une publicité réellement vue : visible à l'écran pendant une seconde. */
export function SeenOnScreen({ id, children }: { id: string; children: ReactNode }) {
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const observer = new IntersectionObserver(
      ([entry]) => {
        clearTimeout(timer);
        if (!entry?.isIntersecting) return;
        timer = setTimeout(() => {
          observer.disconnect();
          recordSponsoredView(id).catch(() => {});
        }, 1000);
      },
      { threshold: 0.4 },
    );
    observer.observe(box.current!);
    return () => {
      clearTimeout(timer);
      observer.disconnect();
    };
  }, [id]);
  return <div ref={box}>{children}</div>;
}
