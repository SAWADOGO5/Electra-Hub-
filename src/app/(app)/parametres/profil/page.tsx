import { ImagePicker, ProfileForm } from "@/components/profile/settings-forms";
import { SettingsPage, SettingsSection } from "@/components/profile/settings-page";
import { countries, LANGUAGES } from "@/lib/locale";
import { requireMember } from "@/lib/session";

export const metadata = { title: "Profil" };

export default async function ProfileSettings() {
  const me = await requireMember();
  return (
    <SettingsPage title="Profil">
      <SettingsSection>
        <div className="flex flex-wrap gap-3">
          <ImagePicker me={me.id} kind="avatar" label="Changer la photo de profil" />
          <ImagePicker me={me.id} kind="cover" label="Changer la couverture" />
        </div>
        <ProfileForm me={me} countries={countries()} languages={LANGUAGES} />
      </SettingsSection>
    </SettingsPage>
  );
}
