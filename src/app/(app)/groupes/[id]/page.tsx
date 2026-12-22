import { ArrowLeft, Settings2 } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Thread } from "@/components/messages/thread";
import { Avatar } from "@/components/profile/avatar";
import { getGroup, getGroupMessages } from "@/lib/queries";
import { requireMember } from "@/lib/session";
import { MESSAGES_PAGE } from "@/lib/validation";

type Props = { params: Promise<{ id: string }> };

export const metadata = { title: "Groupe" };

export default async function GroupPage({ params }: Props) {
  const me = await requireMember();
  const group = await getGroup((await params).id);
  if (!group) notFound();
  const messages = await getGroupMessages(group.id);
  return (
    <div className="flex min-h-[calc(100dvh-10rem)] flex-col lg:min-h-[calc(100dvh-5rem)]">
      <div className="sticky top-0 z-10 -mx-3 flex items-center gap-1 border-b border-[#2f2a23] bg-night px-3 py-2 sm:-mx-4 sm:px-4">
        <Link href="/messages" aria-label="Retour aux messages" className="grid size-11 shrink-0 place-items-center rounded-full text-gold">
          <ArrowLeft className="size-6" aria-hidden />
        </Link>
        <Link href={`/groupes/${group.id}/options`} className="flex min-w-0 flex-1 items-center gap-3 text-ivory">
          <Avatar person={{ display_name: group.name, avatar_path: group.photo_path }} />
          <span className="min-w-0 flex-1">
            <h1 className="truncate font-semibold">{group.name}</h1>
            <span className="block truncate text-sm text-[#a89f8f]">
              {group.members.length} membre{group.members.length > 1 && "s"}
            </span>
          </span>
          <span className="grid size-11 shrink-0 place-items-center text-gold">
            <Settings2 className="size-6" strokeWidth={1.6} aria-hidden />
            <span className="sr-only">Options du groupe</span>
          </span>
        </Link>
      </div>
      <Thread
        key={group.id}
        me={me.id}
        chat={{ kind: "group", id: group.id, canWrite: group.admin || !group.admins_only }}
        first={messages}
        hasOlder={messages.length === MESSAGES_PAGE}
      />
    </div>
  );
}
