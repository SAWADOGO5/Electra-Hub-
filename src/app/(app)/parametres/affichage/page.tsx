import { SettingToggle, TextSize, ThemeToggle } from "@/components/profile/settings-forms";
import { SettingsPage, SettingsSection } from "@/components/profile/settings-page";
import { requireMember } from "@/lib/session";
import { getSettings } from "@/lib/settings";

export const metadata = { title: "Affichage et accessibilité" };

export default async function DisplaySettings() {
  const me = await requireMember();
  const s = await getSettings(me.id);
  return (
    <SettingsPage title="Affichage et accessibilité">
      <SettingsSection>
        <ThemeToggle theme={s.theme} />
        <TextSize value={s.text_size} />
        <SettingToggle name="high_contrast" label="Contraste renforcé" hint="Les textes gris et les bordures ressortent davantage." checked={s.high_contrast} />
        <SettingToggle name="reduce_motion" label="Réduire les animations" hint="Les éléments apparaissent sans mouvement." checked={s.reduce_motion} />
      </SettingsSection>
      <p className="px-1 text-sm text-muted">Un appareil déjà connecté prend ces choix à sa prochaine connexion. Celui-ci les applique tout de suite.</p>
    </SettingsPage>
  );
}
