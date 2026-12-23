import { DeleteAccountForm } from "@/components/profile/settings-forms";
import { SettingsPage, SettingsSection } from "@/components/profile/settings-page";
import { TURNSTILE_SITE_KEY } from "@/lib/env";
import { requireMember } from "@/lib/session";

export const metadata = { title: "Supprimer mon compte" };

export default async function DeleteSettings() {
  await requireMember();
  return (
    <SettingsPage title="Supprimer mon compte">
      <SettingsSection>
        <p className="text-muted">
          Vous voulez garder une copie ? Téléchargez d&apos;abord vos données dans « Compte et sécurité ».
        </p>
        <DeleteAccountForm captcha={TURNSTILE_SITE_KEY} />
      </SettingsSection>
    </SettingsPage>
  );
}
