import type { PageRef } from "@/lib/types";

type Props = { name: string; pages: PageRef[]; page: string; onPage: (id: string) => void; disabled?: boolean };

/** « Publier en tant que » : absent pour un membre qui n'a pas de page. */
export function AuthorField({ name, pages, page, onPage, disabled = false }: Props) {
  if (!pages.length) return null;
  return (
    <div className="space-y-1.5">
      <label htmlFor="publier-en-tant-que" className="block text-sm text-muted">
        Publier en tant que
      </label>
      <select id="publier-en-tant-que" value={page} disabled={disabled} onChange={(e) => onPage(e.target.value)} className="field">
        <option value="">{name} (mon profil)</option>
        {pages.map((p) => (
          <option key={p.id} value={p.id}>
            {p.name} (page)
          </option>
        ))}
      </select>
    </div>
  );
}
