"use client";

import { useId } from "react";
import type { CommentsFrom, Visibility } from "@/lib/types";
import { COMMENTS_FROM, VISIBILITY } from "./audience";

type Props = { visibility: Visibility; onVisibility: (v: Visibility) => void; comments: CommentsFrom; onComments: (v: CommentsFrom) => void; disabled?: boolean; /** Une page est toujours visible par tout le monde. */ page?: boolean };

/** Qui voit et qui commente : les mêmes choix en publiant, en modifiant et dans Paramètres. */
export function AudienceFields({ visibility, onVisibility, comments, onComments, disabled = false, page = false }: Props) {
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
      {page ? (
        <p className="text-sm text-muted">
          Qui peut voir ?<span className="mt-1.5 block py-3 text-base text-text">Tout le monde</span>
        </p>
      ) : (
        choice("v", "Qui peut voir ?", visibility, VISIBILITY, onVisibility)
      )}
      {choice("c", "Qui peut commenter ?", comments, page ? COMMENTS_FROM.map((o) => (o.value === "followers" ? { ...o, label: "Abonnés de la page" } : o)) : COMMENTS_FROM, onComments)}
    </div>
  );
}
