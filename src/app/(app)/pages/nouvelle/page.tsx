import { PageForm } from "@/components/pages/page-forms";
import { countries, LANGUAGES } from "@/lib/locale";
import { requireMember } from "@/lib/session";

export const metadata = { title: "Créer une page" };

export default async function NewPagePage() {
  await requireMember();
  return (
    <div className="space-y-4">
      <h1 className="px-1 font-display text-2xl font-light">Créer une page</h1>
      <section className="sheet space-y-4 p-4 sm:p-6">
        <PageForm countries={countries()} languages={LANGUAGES} />
        <ul className="list-disc space-y-1 pl-5 text-sm text-muted">
          <li>Tous les membres peuvent voir la page et ses publications.</li>
          <li>Votre nom d&apos;utilisateur s&apos;y affiche : « Gérée par ».</li>
          <li>Vous ajouterez la photo et la couverture juste après.</li>
        </ul>
      </section>
    </div>
  );
}
