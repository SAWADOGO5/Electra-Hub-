import Link from "next/link";
import { notFound } from "next/navigation";
import { DeletePageButton, PageForm } from "@/components/pages/page-forms";
import { ImagePicker } from "@/components/profile/settings-forms";
import { SettingsSection } from "@/components/profile/settings-page";
import { buttonClass } from "@/components/ui/button-class";
import { countries, LANGUAGES } from "@/lib/locale";
import { getPage } from "@/lib/queries";
import { requireMember } from "@/lib/session";

export const metadata = { title: "Modifier la page" };

export default async function EditPagePage({ params }: { params: Promise<{ id: string }> }) {
  const me = await requireMember();
  const page = await getPage((await params).id);
  if (!page || page.owner.id !== me.id) notFound();
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2 px-1">
        <h1 className="font-display text-2xl font-light">Modifier la page</h1>
        <Link href={`/pages/${page.id}`} className={buttonClass("line")}>
          Voir la page
        </Link>
      </div>
      {!page.removed_at && (
        <SettingsSection>
          <div className="flex flex-wrap gap-3">
            <ImagePicker me={me.id} page={page.id} kind="avatar" label="Changer la photo" />
            <ImagePicker me={me.id} page={page.id} kind="cover" label="Changer la couverture" />
          </div>
          <PageForm page={page} countries={countries()} languages={LANGUAGES} />
        </SettingsSection>
      )}
      <SettingsSection title="Supprimer la page">
        <p className="text-sm text-muted">La page, ses publications, ses abonnements{page.is_shop && " et les produits de la boutique"} sont effacés. Votre profil ne change pas.</p>
        <DeletePageButton id={page.id} name={page.name} />
      </SettingsSection>
    </div>
  );
}
