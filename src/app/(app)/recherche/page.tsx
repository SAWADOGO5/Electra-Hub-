import { Search } from "lucide-react";
import Form from "next/form";
import { PageRow } from "@/components/pages/page-row";
import { PersonRow } from "@/components/profile/person-row";
import { SubmitButton } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/states";
import { searchPages, searchPeople } from "@/lib/queries";
import { requireMember } from "@/lib/session";

export const metadata = { title: "Recherche" };

export default async function SearchPage({ searchParams }: { searchParams: Promise<{ q?: string | string[] }> }) {
  await requireMember();
  const { q } = await searchParams;
  const query = (typeof q === "string" ? q : "").trim().replace(/^@/, "");
  const [people, pages] = query ? await Promise.all([searchPeople(query), searchPages(query)]) : [[], []];
  return (
    <div className="space-y-4">
      <h1 className="px-1 font-display text-2xl font-light">Rechercher</h1>
      <Form action="/recherche" role="search" className="flex gap-2">
        <label htmlFor="q" className="sr-only">
          Nom d&apos;un membre ou d&apos;une page
        </label>
        <input id="q" name="q" type="search" defaultValue={query} maxLength={60} placeholder="Membre ou page" className="field" />
        <SubmitButton aria-label="Rechercher">
          <Search className="size-5" aria-hidden />
        </SubmitButton>
      </Form>
      {query && (
        <div className="sheet" aria-live="polite">
          {people.length + pages.length ? (
            <ul className="divide-y divide-line">
              {people.map((person) => (
                <PersonRow key={person.id} person={person} />
              ))}
              {pages.map((page) => (
                <PageRow key={page.id} page={page} />
              ))}
            </ul>
          ) : (
            <EmptyState title={`Aucun résultat pour « ${query} »`}>Vérifiez l&apos;orthographe ou essayez une partie du nom.</EmptyState>
          )}
        </div>
      )}
    </div>
  );
}
