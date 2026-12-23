import { PushSettings } from "@/components/notifications/push";
import { SettingToggle } from "@/components/profile/settings-forms";
import { SettingsPage, SettingsSection } from "@/components/profile/settings-page";
import { requireMember } from "@/lib/session";
import { getSettings } from "@/lib/settings";

export const metadata = { title: "Notifications et sons" };

export default async function NotificationSettings() {
  const me = await requireMember();
  const s = await getSettings(me.id);
  return (
    <SettingsPage title="Notifications et sons">
      <SettingsSection>
        <PushSettings me={me.id} />
      </SettingsSection>
      <SettingsSection title="Me prévenir pour">
        <SettingToggle name="notify_reactions" label="Réactions" hint="Quelqu'un réagit à votre publication." checked={s.notify_reactions} />
        <SettingToggle name="notify_comments" label="Commentaires" hint="Un commentaire sur votre publication, ou une réponse au vôtre." checked={s.notify_comments} />
        <SettingToggle name="notify_shares" label="Partages" hint="Quelqu'un partage votre publication." checked={s.notify_shares} />
        <SettingToggle name="notify_follows" label="Abonnements" hint="Un nouvel abonné, une demande, ou votre demande acceptée." checked={s.notify_follows} />
        <SettingToggle
          name="notify_messages"
          label="Messages sur le téléphone"
          hint="Coupé, le téléphone ne vous alerte plus. Vos messages arrivent toujours dans VELORA."
          checked={s.notify_messages}
        />
      </SettingsSection>
      <SettingsSection>
        <SettingToggle
          name="sounds"
          label="Sons"
          hint="Un petit son confirme vos publications, réactions et commentaires, et signale une notification."
          checked={s.sounds}
        />
      </SettingsSection>
    </SettingsPage>
  );
}
