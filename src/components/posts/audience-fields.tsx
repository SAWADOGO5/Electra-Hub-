"use client";

import { useId } from "react";
import type { CommentsFrom, Visibility } from "@/lib/types";
import { COMMENTS_FROM, VISIBILITY } from "./audience";

type Props = { visibility: Visibility; onVisibility: (v: Visibility) => void; comments: CommentsFrom; onComments: (v: CommentsFrom) => void; disabled?: boolean };

/** Qui voit et qui commente : les mêmes choix en publiant, en modifiant et dans Paramètres. */
export function AudienceFields({ visibility, onVisibility, comments, onComments, disabled = false }: Props) {
  const id = useId();
  const choice = <T extends string>(name: string, label: string, value: T, options: { value: T; label: string }[], onChange: (v: T) => void) => (
    <div className="space-y-1.5">
      <label htmlFor={`${id}${name}`} className="block text-sm text-muted">
        {label}
      </label>
      <select id={`${id}${name}`} value={value} disabled={disabled} onChange={(e) => onChange(e.target.value as T)} className="field">
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
    </div>
  );
  return (
    <div className="grid grid-cols-2 gap-3 border-t border-line pt-4">
      {choice("v", "Qui peut voir ?", visibility, VISIBILITY, onVisibility)}
      {choice("c", "Qui peut commenter ?", comments, COMMENTS_FROM, onComments)}
    </div>
  );
}
