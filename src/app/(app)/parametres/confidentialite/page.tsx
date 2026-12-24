import Link from "next/link";
import { PersonRow } from "@/components/profile/person-row";
import { RelationButton } from "@/components/profile/relation-button";
import { PrivateToggle, SettingToggle } from "@/components/profile/settings-forms";
import { SettingsPage, SettingsSection } from "@/components/profile/settings-page";
import { buttonClass } from "@/components/ui/button-class";
import { getBlockedPeople } from "@/lib/queries";
import { requireMember } from "@/lib/session";
import { getSettings } from "@/lib/settings";

export const metadata = { title: "Confidentialité" };

export default async function PrivacySettings() {
  const me = await requireMember();
  const [blocked, settings] = await Promise.all([getBlockedPeople(me.id), getSettings(me.id)]);
  return (
    <SettingsPage title="Confidentialité">
      <SettingsSection>
        <PrivateToggle checked={me.is_private} />
        <SettingToggle
          name="message_requests"
          label="Demandes de message"
          hint="Les personnes que vous ne suivez pas peuvent vous envoyer un premier texte."
          checked={settings.message_requests}
        />
        <SettingToggle
          name="anonymous_messages"
          label="Messages anonymes"
          hint="Les personnes qui voient vos publications peuvent vous écrire sans montrer leur nom."
          checked={settings.anonymous_messages}
        />
        <SettingToggle
          name="ads_by_country"
          label="Publicités de mon pays"
          hint="Votre pays peut servir à choisir les publicités que vous voyez. L'annonceur ne sait pas qui vous êtes."
          checked={settings.ads_by_country}
        />
      </SettingsSection>
      <SettingsSection title="Numéro de téléphone">
        <p className="text-muted">Choisissez si les personnes qui connaissent déjà votre numéro peuvent vous trouver.</p>
        <Link href="/numero" className={buttonClass("line")}>
          Gérer mon numéro
        </Link>
      </SettingsSection>
      <SettingsSection title="Membres bloqués">
        {blocked.length ? (
          <ul className="-mx-4 divide-y divide-line">
            {blocked.map((person) => (
              <PersonRow key={person.id} person={person}>
                <RelationButton action="unblock" personId={person.id} label="Débloquer" />
              </PersonRow>
            ))}
          </ul>
        ) : (
          <p className="text-muted">Vous n&apos;avez bloqué personne.</p>
        )}
      </SettingsSection>
    </SettingsPage>
  );
}
