import { ArrowLeft } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";
import type { ReactNode } from "react";
import { GroupAdd, GroupLink, GroupMute, GroupSettings, LeaveGroup, MemberControls } from "@/components/groups/options";
import { Avatar, PersonName } from "@/components/profile/avatar";
import { WithLinks } from "@/components/ui/with-links";
import { SITE_URL } from "@/lib/env";
import { getGroup, getGroupCandidates } from "@/lib/queries";
import { requireMember } from "@/lib/session";

type Props = { params: Promise<{ id: string }> };

export const metadata = { title: "Options du groupe" };

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="sheet space-y-4 p-4 sm:p-6">
      <h2 className="font-display text-xl">{title}</h2>
      {children}
    </section>
  );
}

export default async function GroupOptionsPage({ params }: Props) {
  const me = await requireMember();
  const group = await getGroup((await params).id);
  if (!group) notFound();
  const candidates = group.admin ? await getGroupCandidates(group.id) : [];
  return (
    <div className="space-y-4">
      <Link href={`/groupes/${group.id}`} className="inline-flex min-h-11 items-center gap-2 px-1 text-gold">
        <ArrowLeft className="size-5" aria-hidden />
        Retour à la discussion
      </Link>
      <div className="flex flex-col items-center gap-3 text-center">
        <Avatar person={{ display_name: group.name, avatar_path: group.photo_path }} size="lg" />
        <h1 className="max-w-full break-words font-display text-2xl font-light">{group.name}</h1>
        {group.description && (
          <p dir="auto" className="max-w-md whitespace-pre-wrap break-words text-muted">
            <WithLinks text={group.description} />
          </p>
        )}
      </div>
      <Section title="Notifications">
        <GroupMute id={group.id} muted={group.muted} />
      </Section>
      {group.admin && (
        <>
          <Section title="Ajouter des personnes">
            <GroupAdd id={group.id} people={candidates} />
          </Section>
          <Section title="Lien du groupe">
            <GroupLink id={group.id} url={group.invite_code && `${SITE_URL}/groupes/rejoindre/${group.invite_code}`} />
          </Section>
        </>
      )}
      <Section title={`Membres (${group.members.length})`}>
        <ul className="divide-y divide-line">
          {group.members.map(({ person, admin }) => (
            <li key={person.id} className="flex flex-wrap items-center gap-3 py-3">
              <Link href={`/u/${person.username}`} className="flex min-w-0 flex-1 items-center gap-3">
                <Avatar person={person} />
                <span className="min-w-0">
                  <PersonName person={person} />
                  <span className="block truncate text-sm text-muted">{person.id === me.id ? "Vous" : `@${person.username}`}</span>
                </span>
              </Link>
              {admin && <span className="shrink-0 text-sm text-accent">Administrateur</span>}
              {group.admin && person.id !== me.id && <MemberControls id={group.id} person={person} admin={admin} />}
            </li>
          ))}
        </ul>
      </Section>
      {group.admin && (
        <Section title="Réglages du groupe">
          <GroupSettings me={me.id} group={group} />
        </Section>
      )}
      <section className="sheet p-4 sm:p-6">
        <LeaveGroup id={group.id} />
      </section>
    </div>
  );
}
