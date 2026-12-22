import { BellOff, Phone, Users } from "lucide-react";
import Link from "next/link";
import { RefreshList } from "@/components/messages/refresh-list";
import { Avatar, PersonName } from "@/components/profile/avatar";
import { buttonClass } from "@/components/ui/button-class";
import { EmptyState } from "@/components/ui/states";
import { timeAgo } from "@/lib/locale";
import { eventText } from "@/lib/group-events";
import { getConversations, getGroups } from "@/lib/queries";
import { requireMember } from "@/lib/session";
import type { Conversation, Group, Person } from "@/lib/types";

export const metadata = { title: "Messages" };

type Row = {
  key: string;
  href: string;
  at: string;
  unread: boolean;
  text: string;
  muted?: boolean;
  /** Vide pour un groupe. */
  person?: Person;
  name: string;
  photo: string | null;
};

const content = (last: Conversation["last"]) => (last.deleted ? "Message supprimé" : last.body || (last.voice ? "Message vocal" : "Photo"));

const fromPerson = (c: Conversation): Row => ({
  key: c.id,
  href: `/messages/${c.person.username}`,
  at: c.last.created_at,
  unread: c.unread,
  text: `${c.last.mine && !c.last.deleted ? "Vous : " : ""}${content(c.last)}`,
  person: c.person,
  name: c.person.display_name,
  photo: c.person.avatar_path,
});

const fromGroup = (g: Group): Row => ({
  key: g.id,
  href: `/groupes/${g.id}`,
  at: g.at,
  unread: g.unread,
  muted: g.muted,
  text: !g.last ? "Aucun message" : g.last.event ? eventText(g.last.event, g.last.mine ? null : g.last.author) : `${g.last.mine ? "Vous" : g.last.author} : ${content(g.last)}`,
  name: g.name,
  photo: g.photo_path,
});

function Rows({ items }: { items: Row[] }) {
  return (
    <ul className="divide-y divide-line">
      {items.map((row) => (
        <li key={row.key}>
          <Link href={row.href} className={`flex items-center gap-3 px-4 py-3 ${row.unread ? "bg-raised" : ""}`}>
            <Avatar person={{ display_name: row.name, avatar_path: row.photo }} />
            <span className="min-w-0 flex-1">
              {row.person ? (
                <PersonName person={row.person} />
              ) : (
                <span className="flex items-center gap-1.5 font-semibold">
                  <span className="truncate">{row.name}</span>
                  <Users className="size-4 shrink-0 text-accent" role="img" aria-label="Groupe" />
                  {row.muted && <BellOff className="size-4 shrink-0 text-muted" role="img" aria-label="En sourdine" />}
                </span>
              )}
              <span dir="auto" className={`block truncate text-sm ${row.unread ? "font-semibold" : "text-muted"}`}>
                {row.text}
              </span>
            </span>
            <span className="flex shrink-0 flex-col items-end gap-1.5">
              <time dateTime={row.at} className="text-sm text-muted">
                {timeAgo(row.at)}
              </time>
              {row.unread && <span className="size-2.5 rounded-full bg-accent" role="img" aria-label="Non lu" />}
            </span>
          </Link>
        </li>
      ))}
    </ul>
  );
}

export default async function MessagesPage() {
  await requireMember();
  const [people, groups] = await Promise.all([getConversations(), getGroups()]);
  const requests = people.filter((c) => c.request).map(fromPerson);
  const others = [...people.filter((c) => !c.request).map(fromPerson), ...groups.map(fromGroup)].sort((a, b) => Date.parse(b.at) - Date.parse(a.at));
  return (
    <div className="space-y-4">
      <RefreshList />
      <h1 className="px-1 font-display text-2xl font-light">Messages</h1>
      <div className="grid grid-cols-2 gap-2">
        <Link href="/numero" className={buttonClass("line")}>
          <Phone className="size-5 shrink-0" aria-hidden />
          Par numéro
        </Link>
        <Link href="/groupes/nouveau" className={buttonClass("line")}>
          <Users className="size-5 shrink-0" aria-hidden />
          Nouveau groupe
        </Link>
      </div>
      {requests.length > 0 && (
        <section className="sheet overflow-hidden">
          <h2 className="px-4 pt-4 font-display text-xl">Demandes de message</h2>
          <p className="px-4 pb-2 text-sm text-muted">Ces personnes ne sauront pas que vous avez lu leur message tant que vous n&apos;avez pas accepté.</p>
          <Rows items={requests} />
        </section>
      )}
      {(others.length > 0 || requests.length === 0) && (
        <div className="sheet overflow-hidden">
          {others.length > 0 ? (
            <Rows items={others} />
          ) : (
            <EmptyState
              title="Aucune conversation"
              action={
                <Link href="/recherche" className={buttonClass()}>
                  Trouver une personne
                </Link>
              }
            >
              Ouvrez le profil d&apos;une personne, puis touchez « Message ». Vous pouvez aussi la trouver avec son numéro.
            </EmptyState>
          )}
        </div>
      )}
    </div>
  );
}
