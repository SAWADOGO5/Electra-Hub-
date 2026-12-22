import Link from "next/link";
import { redirect } from "next/navigation";
import { JoinGroup } from "@/components/groups/join";
import { Avatar } from "@/components/profile/avatar";
import { buttonClass } from "@/components/ui/button-class";
import { EmptyState } from "@/components/ui/states";
import { getGroupByLink } from "@/lib/queries";
import { requireMember } from "@/lib/session";

type Props = { params: Promise<{ code: string }> };

export const metadata = { title: "Rejoindre un groupe" };

export default async function JoinGroupPage({ params }: Props) {
  await requireMember();
  const { code } = await params;
  const group = await getGroupByLink(code);
  if (group?.member) redirect(`/groupes/${group.id}`);
  if (!group) {
    return (
      <div className="sheet">
        <EmptyState
          title="Ce lien ne marche plus"
          action={
            <Link href="/messages" className={buttonClass()}>
              Voir mes messages
            </Link>
          }
        >
          Demandez un nouveau lien à un administrateur du groupe.
        </EmptyState>
      </div>
    );
  }
  return (
    <div className="sheet flex flex-col items-center gap-4 p-6 text-center">
      <Avatar person={{ display_name: group.name, avatar_path: group.photo_path }} size="lg" />
      <h1 className="max-w-full break-words font-display text-2xl">{group.name}</h1>
      <p className="text-muted">
        {group.members} membre{group.members > 1 && "s"}
      </p>
      {group.description && (
        <p dir="auto" className="max-w-md whitespace-pre-wrap break-words">
          {group.description}
        </p>
      )}
      <p className="max-w-sm text-sm text-muted">
        Les membres verront votre nom et vos messages. Vous verrez les messages envoyés après votre arrivée, et vous pourrez partir quand vous voulez.
      </p>
      <JoinGroup code={code} />
    </div>
  );
}
