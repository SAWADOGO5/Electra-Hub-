"use client";

import { Plus, X } from "lucide-react";
import { useState } from "react";
import { Field } from "@/components/ui/field";
import { buttonClass } from "@/components/ui/button-class";
import type { About, Entry } from "@/lib/types";
import { LIMITS } from "@/lib/validation";

type Row = Entry & { key: number };
type ListProps = { name: "services" | "links"; title: string; one: string; hint: string; labels: [string, string]; examples: [string, string]; start: Entry[]; error: string | undefined };

/** Lignes « nom + adresse », envoyées en JSON dans un seul champ caché. */
function EntryList({ name, title, one, hint, labels, examples, start, error }: ListProps) {
  const [rows, setRows] = useState<Row[]>(() => start.map((e, key) => ({ ...e, key })));
  const [next, setNext] = useState(start.length);
  const set = (key: number, change: Partial<Entry>) => setRows((all) => all.map((r) => (r.key === key ? { ...r, ...change } : r)));
  return (
    <fieldset className="space-y-2" aria-describedby={`${name}-note`}>
      <legend className="text-sm font-semibold">{title}</legend>
      <input type="hidden" name={name} value={JSON.stringify(rows.map(({ label, url }) => ({ label, url })))} />
      {rows.map((row, i) => (
        <div key={row.key} className="flex items-start gap-2 rounded-xl border border-line p-2">
          <div className="min-w-0 grow space-y-2">
            <input className="field" aria-label={`${labels[0]} ${i + 1}`} placeholder={examples[0]} maxLength={LIMITS.name} value={row.label} onChange={(e) => set(row.key, { label: e.target.value })} />
            <input
              className="field"
              aria-label={`${labels[1]} ${i + 1}`}
              placeholder={examples[1]}
              inputMode="url"
              autoCapitalize="none"
              autoCorrect="off"
              spellCheck={false}
              maxLength={300}
              value={row.url}
              onChange={(e) => set(row.key, { url: e.target.value })}
            />
          </div>
          <button type="button" aria-label={`Retirer ${one} ${i + 1}`} onClick={() => setRows((all) => all.filter((r) => r.key !== row.key))} className="grid size-11 shrink-0 place-items-center rounded-full text-muted hover:text-danger">
            <X className="size-5" aria-hidden />
          </button>
        </div>
      ))}
      {rows.length < LIMITS.entries && (
        <button
          type="button"
          className={buttonClass("soft")}
          onClick={() => {
            setRows((all) => [...all, { label: "", url: "", key: next }]);
            setNext(next + 1);
          }}
        >
          <Plus className="size-5" aria-hidden />
          Ajouter {one}
        </button>
      )}
      <p id={`${name}-note`} role={error ? "alert" : undefined} className={`text-sm ${error ? "text-danger" : "text-muted"}`}>
        {error ?? hint}
      </p>
    </fieldset>
  );
}

/** Compétences, services et liens : les mêmes champs pour un profil et pour une page. */
export function AboutFields({ about, errors }: { about?: About; errors: Record<string, string> | undefined }) {
  const [skills, setSkills] = useState(about?.skills.join(", ") ?? "");
  return (
    <>
      <Field label="Compétences (facultatif)" name="skills" hint="Séparez-les par une virgule. Exemple : couture, broderie, coupe" error={errors?.skills} value={skills} onChange={(e) => setSkills(e.target.value)} />
      <EntryList name="services" title="Services (facultatif)" one="un service" hint="Ce que vous proposez. L'adresse est facultative." labels={["Nom du service", "Adresse du service"]} examples={["Couture sur mesure", "Lien (facultatif)"]} start={about?.services ?? []} error={errors?.services} />
      <EntryList name="links" title="Liens (facultatif)" one="un lien" hint="Votre boutique, votre site, une autre page…" labels={["Nom du lien", "Adresse du lien"]} examples={["Ma boutique", "maboutique.com"]} start={about?.links ?? []} error={errors?.links} />
    </>
  );
}
