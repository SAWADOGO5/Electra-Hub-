import { PostList } from "@/components/posts/post-list";
import { EmptyState } from "@/components/ui/states";
import { getPosts } from "@/lib/queries";
import { requireMember } from "@/lib/session";

export const metadata = { title: "Enregistrements" };

export default async function SavedPage() {
  const me = await requireMember();
  const source = { kind: "saved" } as const;
  const first = await getPosts(source);
  return (
    <div className="space-y-4">
      <div className="px-1">
        <h1 className="font-display text-2xl font-light">Enregistrements</h1>
        <p className="text-sm text-muted">Vous seul voyez cette liste.</p>
      </div>
      <PostList
        key={first.items[0]?.id ?? "vide"}
        first={first}
        source={source}
        me={me.id}
        empty={
          <EmptyState title="Rien d'enregistré pour l'instant">
            Touchez le marque-page sous une publication pour la retrouver ici.
          </EmptyState>
        }
      />
    </div>
  );
}
