import { Search } from "lucide-react";
import Form from "next/form";
import { PersonRow } from "@/components/profile/person-row";
import { SubmitButton } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/states";
import { searchPeople } from "@/lib/queries";
import { requireMember } from "@/lib/session";

export const metadata = { title: "Recherche" };

export default async function SearchPage({ searchParams }: { searchParams: Promise<{ q?: string | string[] }> }) {
  await requireMember();
  const { q } = await searchParams;
  const query = (typeof q === "string" ? q : "").trim().replace(/^@/, "");
  const people = query ? await searchPeople(query) : [];
  return (
    <div className="space-y-4">
      <h1 className="px-1 font-display text-2xl font-light">Rechercher un membre</h1>
      <Form action="/recherche" role="search" className="flex gap-2">
        <label htmlFor="q" className="sr-only">
          Nom ou nom d&apos;utilisateur
        </label>
        <input id="q" name="q" type="search" defaultValue={query} maxLength={60} placeholder="Nom ou nom d'utilisateur" className="field" />
        <SubmitButton aria-label="Rechercher">
          <Search className="size-5" aria-hidden />
        </SubmitButton>
      </Form>
      {query && (
        <div className="sheet" aria-live="polite">
          {people.length ? (
            <ul className="divide-y divide-line">
              {people.map((person) => (
                <PersonRow key={person.id} person={person} />
              ))}
            </ul>
          ) : (
            <EmptyState title={`Aucun membre pour « ${query} »`}>Vérifiez l&apos;orthographe ou essayez une partie du nom.</EmptyState>
          )}
        </div>
      )}
    </div>
  );
}
