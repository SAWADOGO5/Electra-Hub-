import { CirclePlus, Clapperboard } from "lucide-react";
import Link from "next/link";
import { Avatar } from "@/components/profile/avatar";
import { GEMS, gemFor } from "@/components/ui/gems";
import { postImageUrl } from "@/lib/media";
import type { Person, StoryAuthor } from "@/lib/types";
import { STORY_COLORS } from "./colors";

const tile = "flex flex-1 flex-col items-center justify-center gap-2 rounded-xl px-2 text-center text-sm leading-tight text-white";

/** Grandes cartes en haut du fil. L'anneau doré signale une story pas encore vue. « saver » : aucune photo n'est chargée. */
export function StoryBar({ me, authors, saver }: { me: Person; authors: StoryAuthor[]; saver: boolean }) {
  return (
    <section aria-label="Stories">
      <ul className="flex gap-1 overflow-x-auto px-1 pb-1">
        <li className="flex h-52 w-28 shrink-0 flex-col gap-1">
          <Link href="/story/nouvelle" className={tile} style={{ background: "linear-gradient(180deg, #2f7bf5, #1257cc)" }}>
            <CirclePlus className="size-8" strokeWidth={1.6} aria-hidden />
            Créer une story
          </Link>
          <Link href="/reels/nouveau" className={tile} style={{ background: "linear-gradient(200deg, #a83a6b, #c4501f)" }}>
            <Clapperboard className="size-8" strokeWidth={1.6} aria-hidden />
            Créer un réel
          </Link>
        </li>
        {authors.map((author) => {
          const { last } = author;
          return (
            <li key={author.id} className="shrink-0">
              <Link
                href={`/stories/${author.username}`}
                aria-label={`${author.id === me.id ? "Votre story" : `Story de ${author.display_name}`}${author.unseen ? ", nouvelle" : ""}`}
                className={`relative block h-52 w-28 overflow-hidden rounded-xl ${last?.color ? "" : GEMS[gemFor(author.display_name)]}`}
                style={last?.color ? { background: STORY_COLORS[last.color].background } : undefined}
              >
                {last?.media_path && !saver && (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={postImageUrl(last.media_path)} alt="" loading="lazy" decoding="async" className="size-full object-cover" />
                )}
                {last?.color && (
                  <span dir="auto" className="absolute inset-x-2 top-16 line-clamp-4 break-words text-center text-sm leading-snug text-[#f5efe1]">
                    {last.body}
                  </span>
                )}
                <span className={`absolute left-2 top-2 rounded-full border-[3px] ${author.avatar_path ? "" : "bg-surface"} ${author.unseen ? "border-gold" : "border-[#b9bdc4]"}`}>
                  <Avatar person={author} size="sm" />
                </span>
                <span className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/85 to-transparent p-2 pt-8 text-sm font-semibold leading-tight text-[#f5efe1]">
                  <span className="line-clamp-2 break-words">{author.id === me.id ? "Votre story" : author.display_name}</span>
                </span>
              </Link>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
