"use client";

import { useState } from "react";

const SHORT = 110;

/** Présentation centrée, coupée si elle est longue. */
export function LongText({ text }: { text: string }) {
  const [open, setOpen] = useState(text.length <= SHORT + 30);
  return (
    <p dir="auto" className="mt-3 whitespace-pre-wrap break-words text-center leading-relaxed">
      {open ? text : `${text.slice(0, SHORT).replace(/\s+\S*$/, "")}… `}
      {!open && (
        <button type="button" onClick={() => setOpen(true)} className="font-semibold text-muted">
          Voir plus
        </button>
      )}
    </p>
  );
}
