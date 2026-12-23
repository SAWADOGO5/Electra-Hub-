import { PostList } from "@/components/posts/post-list";
import { EmptyState } from "@/components/ui/states";
import { getPosts } from "@/lib/queries";
import { requireMember } from "@/lib/session";

export const metadata = { title: "Corbeille" };

export default async function TrashPage() {
  const me = await requireMember();
  const source = { kind: "trash" } as const;
  const first = await getPosts(source);
  return (
    <div className="space-y-4">
      <div className="px-1">
        <h1 className="font-display text-2xl font-light">Corbeille</h1>
        <p className="text-sm text-muted">Vous seul voyez ces publications. Elles s&apos;effacent définitivement après 30 jours.</p>
      </div>
      <PostList
        key={first.items[0]?.id ?? "vide"}
        first={first}
        source={source}
        me={me.id}
        empty={<EmptyState title="La corbeille est vide">Pour y placer une publication, touchez ses trois points, puis « Mettre à la corbeille ».</EmptyState>}
      />
    </div>
  );
}
