import Link from "next/link";
import { AnonymousActions } from "@/components/messages/anonymous-actions";
import { SettingToggle } from "@/components/profile/settings-forms";
import { EmptyState } from "@/components/ui/states";
import { timeAgo } from "@/lib/locale";
import { getAnonymousMessages } from "@/lib/queries";
import { requireMember } from "@/lib/session";
import { getSettings } from "@/lib/settings";

export const metadata = { title: "Messages anonymes" };

export default async function AnonymousPage() {
  const me = await requireMember();
  const [messages, settings] = await Promise.all([getAnonymousMessages(me.id), getSettings(me.id)]);
  return (
    <div className="space-y-4">
      <h1 className="px-1 font-display text-2xl font-light">Messages anonymes</h1>
      <div className="sheet p-4">
        <SettingToggle
          name="anonymous_messages"
          label="Recevoir des messages anonymes"
          hint="Le bouton « Message anonyme » s'affiche sous vos publications."
          checked={settings.anonymous_messages}
        />
      </div>
      {messages.length ? (
        <ul className="space-y-2">
          {messages.map((m) => (
            <li key={m.id} className="sheet space-y-2 p-4">
              <p dir="auto" className="whitespace-pre-wrap break-words text-lg leading-relaxed">
                {m.body}
              </p>
              <Link href={`/publication/${m.post_id}`} className="block truncate text-sm text-muted">
                <time dateTime={m.created_at}>{timeAgo(m.created_at)}</time> · Sous votre publication{m.post?.body ? ` « ${m.post.body} »` : ""}
              </Link>
              <AnonymousActions id={m.id} />
            </li>
          ))}
        </ul>
      ) : (
        <div className="sheet">
          <EmptyState title="Aucun message anonyme">Ceux que les membres vous écrivent sous vos publications s&apos;afficheront ici, sans leur nom.</EmptyState>
        </div>
      )}
    </div>
  );
}
