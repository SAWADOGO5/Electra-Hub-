"use client";

import { useState } from "react";
import { Avatar, PersonName } from "@/components/profile/avatar";
import type { Person } from "@/lib/types";

/** Cases à cocher, avec un filtre dès que la liste est longue. */
export function PeoplePicker({ people, chosen, onChange }: { people: Person[]; chosen: string[]; onChange: (ids: string[]) => void }) {
  const [filter, setFilter] = useState("");
  const term = filter.trim().toLowerCase();
  const shown = term ? people.filter((p) => `${p.display_name} ${p.username}`.toLowerCase().includes(term)) : people;
  if (!people.length) {
    return (
      <p className="text-muted">
        Personne à ajouter pour l&apos;instant. Vous pouvez ajouter les personnes qui vous suivent, ou avec qui vous discutez déjà. Les autres peuvent
        venir avec le lien du groupe.
      </p>
    );
  }
  return (
    <fieldset className="space-y-3">
      <legend className="text-sm font-semibold">Personnes à ajouter{chosen.length > 0 && ` (${chosen.length})`}</legend>
      {people.length > 8 && <input type="search" aria-label="Chercher dans la liste" placeholder="Chercher un nom" value={filter} onChange={(e) => setFilter(e.target.value)} className="field" />}
      <ul className="max-h-96 divide-y divide-line overflow-y-auto rounded-xl border border-line">
        {shown.map((person) => (
          <li key={person.id}>
            <label className="flex min-h-14 items-center gap-3 px-3 py-2">
              <Avatar person={person} size="sm" />
              <span className="min-w-0 flex-1">
                <PersonName person={person} />
                <span className="block truncate text-sm text-muted">@{person.username}</span>
              </span>
              <input
                type="checkbox"
                className="size-5 shrink-0 accent-[var(--color-gold)]"
                checked={chosen.includes(person.id)}
                onChange={(e) => onChange(e.target.checked ? [...chosen, person.id] : chosen.filter((c) => c !== person.id))}
              />
            </label>
          </li>
        ))}
        {!shown.length && <li className="px-3 py-4 text-muted">Aucun nom ne correspond.</li>}
      </ul>
    </fieldset>
  );
}
