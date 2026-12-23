import Link from "next/link";
import { z } from "zod";
import { ReelViewer } from "@/components/reels/reel-viewer";
import { buttonClass } from "@/components/ui/button-class";
import { EmptyState } from "@/components/ui/states";
import { getPost, getPosts } from "@/lib/queries";
import { requireMember } from "@/lib/session";

export const metadata = { title: "Réels" };

/** « ?debut= » : le réel touché dans le fil s'ouvre en premier. */
export default async function ReelsPage({ searchParams }: { searchParams: Promise<{ debut?: unknown }> }) {
  const me = await requireMember();
  const { debut } = await searchParams;
  const [page, asked] = await Promise.all([getPosts({ kind: "reels" }), z.uuid().safeParse(debut).success ? getPost(debut as string) : null]);
  const start = asked?.media[0]?.video_path && !asked.trashed_at ? asked : null;
  const items = start ? [start, ...page.items.filter((p) => p.id !== start.id)] : page.items;
  if (!items.length) {
    return (
      <div className="sheet">
        <EmptyState
          title="Aucun réel pour le moment"
          action={
            <Link href="/reels/nouveau" className={buttonClass()}>
              Créer le premier réel
            </Link>
          }
        >
          Un réel est une courte vidéo, d&apos;une minute au maximum.
        </EmptyState>
      </div>
    );
  }
  return <ReelViewer key={items[0]!.id} first={{ ...page, items }} me={me.id} />;
}
