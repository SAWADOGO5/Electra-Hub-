import { Clapperboard, Play } from "lucide-react";
import Link from "next/link";
import { postImageUrl } from "@/lib/media";
import { getPosts } from "@/lib/queries";
import { getSettings } from "@/lib/settings";

const card = "relative block h-44 w-28 overflow-hidden rounded-2xl border border-[#2f2a23] bg-[#14120f]";

/** Les derniers réels, en aperçu dans le fil. Absent tant que personne n'en a publié. */
export async function ReelStrip({ me }: { me: string }) {
  const [page, settings] = await Promise.all([getPosts({ kind: "reels" }).catch(() => null), getSettings(me)]);
  if (!page?.items.length) return null;
  return (
    <section aria-labelledby="reels-title" className="space-y-3">
      <div className="flex items-baseline justify-between px-1">
        <h2 id="reels-title" className="font-display text-lg text-ivory">
          Réels
        </h2>
        <Link href="/reels" className="min-h-11 py-2.5 text-sm text-gold">
          Tout voir
        </Link>
      </div>
      <ul className="-mx-3 flex gap-2 overflow-x-auto px-3 sm:-mx-4 sm:px-4">
        <li className="shrink-0">
          <Link href="/reels/nouveau" className={`${card} flex flex-col items-center justify-center gap-3 px-2 text-center text-sm text-ivory`}>
            <span className="grid size-11 place-items-center rounded-full bg-gold text-night">
              <Clapperboard className="size-5" aria-hidden />
            </span>
            Créer un réel
          </Link>
        </li>
        {page.items.map((post) => (
          <li key={post.id} className="shrink-0">
            <Link href={`/reels?debut=${post.id}`} aria-label={`Réel de ${post.author.display_name}`} className={card}>
              {!settings.data_saver && (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={postImageUrl(post.media[0]!.path)} alt="" loading="lazy" decoding="async" className="size-full object-cover" />
              )}
              <span className="absolute inset-x-0 bottom-0 flex items-center gap-1 bg-gradient-to-t from-black/85 to-transparent p-2 pt-6 text-sm text-[#f5efe1]">
                <Play className="size-3.5 shrink-0" aria-hidden />
                <span className="truncate">{post.author.display_name}</span>
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
