import { Bookmark, Trash2 } from "lucide-react";
import { PostDefaults } from "@/components/profile/settings-forms";
import { SettingsList, SettingsPage, SettingsSection } from "@/components/profile/settings-page";
import { requireMember } from "@/lib/session";
import { getSettings } from "@/lib/settings";

export const metadata = { title: "Publications" };

export default async function PostSettings() {
  const me = await requireMember();
  const settings = await getSettings(me.id);
  return (
    <SettingsPage title="Publications">
      <SettingsSection title="Choix par défaut">
        <p className="text-muted">Ils sont déjà cochés quand vous écrivez une nouvelle publication. Vous pouvez les changer à chaque fois.</p>
        <PostDefaults visibility={settings.post_visibility} comments={settings.post_comments} />
      </SettingsSection>
      <SettingsList
        entries={[
          { href: "/enregistrements", label: "Enregistrements", hint: "Les publications que vous gardez", Icon: Bookmark, gem: "gold" },
          { href: "/corbeille", label: "Corbeille", hint: "Restaurer ou effacer vos publications", Icon: Trash2, gem: "ruby" },
        ]}
      />
    </SettingsPage>
  );
}
