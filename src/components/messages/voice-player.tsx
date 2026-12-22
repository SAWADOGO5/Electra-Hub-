"use client";

import { Pause, Play } from "lucide-react";
import { useEffect, useRef, useState } from "react";

/** 75 → « 1:15 » */
export const clock = (seconds: number) => `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, "0")}`;

// Un seul message vocal à la fois.
let playing: HTMLAudioElement | null = null;

/** La durée vient du message : beaucoup de téléphones ne l'écrivent pas dans le fichier. */
export function VoicePlayer({ src, seconds }: { src: string; seconds: number }) {
  const audio = useRef<HTMLAudioElement>(null);
  const [on, setOn] = useState(false);
  const [at, setAt] = useState(0);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    const element = audio.current;
    return () => element?.pause();
  }, []);

  function toggle() {
    const element = audio.current;
    if (!element) return;
    if (on) return element.pause();
    if (playing !== element) playing?.pause();
    playing = element;
    setFailed(false);
    element.play().catch((cause) => {
      // « AbortError » : mis en pause avant le début, ce n'est pas une panne.
      if (!(cause instanceof DOMException && cause.name === "AbortError")) setFailed(true);
    });
  }

  return (
    <div className="min-w-52">
      <div className="flex items-center gap-3">
        <button
          type="button"
          onClick={toggle}
          aria-label={on ? "Mettre en pause" : `Écouter le message vocal, ${clock(seconds)}`}
          className="grid size-11 shrink-0 place-items-center rounded-full bg-gold text-night"
        >
          {on ? <Pause className="size-5" aria-hidden /> : <Play className="size-5 translate-x-px" aria-hidden />}
        </button>
        <span className="h-1.5 flex-1 overflow-hidden rounded-full bg-line" aria-hidden>
          <span className="block h-full rounded-full bg-accent" style={{ width: `${Math.min(100, (at / seconds) * 100)}%` }} />
        </span>
        <span className="text-sm tabular-nums text-muted">{clock(on || at > 0 ? at : seconds)}</span>
      </div>
      <audio
        ref={audio}
        src={src}
        preload="none"
        onPlay={() => setOn(true)}
        onPause={() => setOn(false)}
        onEnded={() => {
          setOn(false);
          setAt(0);
        }}
        onTimeUpdate={(event) => setAt(event.currentTarget.currentTime)}
      />
      {failed && (
        <p role="alert" className="pt-1 text-sm text-danger">
          Lecture impossible. Vérifiez votre connexion ou mettez à jour votre navigateur.
        </p>
      )}
    </div>
  );
}
