import { z } from "zod";
import { Composer } from "@/components/posts/composer";
import { Notice } from "@/components/ui/field";
import { getArticle } from "@/lib/news";
import { getMyPages, getPost } from "@/lib/queries";
import { requireMember } from "@/lib/session";
import { getSettings } from "@/lib/settings";

export const metadata = { title: "Publier" };

/** « ?partager= » : une publication. « ?actualite= » : un titre de l'onglet Actualités. */
async function findShared(partager: unknown, actualite: unknown) {
  if (typeof actualite === "string") {
    const article = await getArticle(actualite);
    return article && { article };
  }
  if (!z.uuid().safeParse(partager).success) return null;
  const post = await getPost(partager as string);
  // Partager un partage renvoie à l'original ; la base applique la même règle.
  const target = post?.is_share ? post.original : post?.visibility === "public" && !post.trashed_at && !post.removed_at ? post : null;
  return target && { post: target };
}

export default async function PublishPage({ searchParams }: { searchParams: Promise<{ partager?: unknown; actualite?: unknown; page?: unknown }> }) {
  const me = await requireMember();
  const { partager, actualite, page } = await searchParams;
  const asked = partager !== undefined || actualite !== undefined;
  const [shared, settings, pages] = await Promise.all([asked ? findShared(partager, actualite) : null, getSettings(me.id), getMyPages(me.id)]);
  const open = pages.filter((p) => !p.removed_at);
  return (
    <div className="space-y-4">
      <h1 className="px-1 font-display text-2xl font-light">{shared ? "Partager" : "Nouvelle publication"}</h1>
      {asked && !shared && <Notice>Ce contenu ne peut pas être partagé, ou n&apos;existe plus. Vous pouvez écrire une publication.</Notice>}
      <Composer key={`${shared ? "partage" : "nouvelle"} ${String(page)}`} me={me} pages={open} startPage={open.find((p) => p.id === page)?.id ?? ""} shared={shared} defaults={{ visibility: settings.post_visibility, comments: settings.post_comments }} />
    </div>
  );
}
