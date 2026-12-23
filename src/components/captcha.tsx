"use client";

import { useEffect, useRef, useState } from "react";

type Turnstile = { render: (box: HTMLElement, options: Record<string, unknown>) => string; reset: (id: string) => void; remove: (id: string) => void };
declare global {
  interface Window {
    turnstile?: Turnstile;
  }
}

let loading: Promise<Turnstile> | undefined;
/** Chargé seulement sur les pages qui en ont besoin. */
const load = () =>
  (loading ??= new Promise<Turnstile>((resolve, reject) => {
    const script = document.createElement("script");
    script.src = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";
    script.onload = () => (window.turnstile ? resolve(window.turnstile) : reject(new Error("Turnstile absent")));
    script.onerror = () => reject(new Error("Turnstile non chargé"));
    document.head.append(script);
  }).catch((cause: unknown) => {
    loading = undefined;
    throw cause;
  }));

/**
 * « Je ne suis pas un robot ». Ajoute au formulaire un champ caché que Supabase vérifie.
 * « attempt » change après chaque envoi : une preuve ne sert qu'une fois.
 * « onReady » dit si le formulaire peut partir. En cas de panne de Cloudflare il le peut aussi : Supabase décide.
 */
export function Captcha({ siteKey, attempt, onReady }: { siteKey: string; attempt: unknown; onReady: (ready: boolean) => void }) {
  const box = useRef<HTMLDivElement>(null);
  const widget = useRef<string>(undefined);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (!siteKey) return;
    let gone = false;
    const broken = () => {
      setFailed(true);
      onReady(true);
    };
    load()
      .then((turnstile) => {
        if (gone || !box.current) return;
        widget.current = turnstile.render(box.current, {
          sitekey: siteKey,
          language: "fr",
          theme: "auto",
          size: "flexible",
          callback: () => {
            setFailed(false);
            onReady(true);
          },
          "expired-callback": () => onReady(false),
          "error-callback": broken,
        });
      })
      .catch(() => !gone && broken());
    return () => {
      gone = true;
      if (widget.current) window.turnstile?.remove(widget.current);
      widget.current = undefined;
    };
  }, [siteKey, onReady]);

  useEffect(() => {
    if (!widget.current) return;
    onReady(false);
    window.turnstile?.reset(widget.current);
  }, [attempt, onReady]);

  if (!siteKey) return null;
  return (
    <div>
      <div ref={box} className="min-h-[65px]" />
      {failed && (
        <p role="alert" className="text-sm text-danger">
          La vérification anti-robot ne s&apos;est pas chargée. Vérifiez votre connexion, puis rechargez la page.
        </p>
      )}
    </div>
  );
}
