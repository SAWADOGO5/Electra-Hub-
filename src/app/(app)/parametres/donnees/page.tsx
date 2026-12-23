import { SettingToggle } from "@/components/profile/settings-forms";
import { SettingsPage, SettingsSection } from "@/components/profile/settings-page";
import { requireMember } from "@/lib/session";
import { getSettings } from "@/lib/settings";

export const metadata = { title: "Données mobiles" };

export default async function DataSettings() {
  const me = await requireMember();
  const settings = await getSettings(me.id);
  return (
    <SettingsPage title="Données mobiles">
      <SettingsSection>
        <SettingToggle
          name="data_saver"
          label="Économiseur de données"
          hint="Les photos des publications se chargent seulement quand vous les touchez."
          checked={settings.data_saver}
        />
        <p className="text-sm text-muted">Dans tous les cas, vos photos sont réduites avant l&apos;envoi et la suite du fil se charge quand vous le demandez.</p>
      </SettingsSection>
    </SettingsPage>
  );
}
