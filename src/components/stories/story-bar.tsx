import { Plus } from "lucide-react";
import Link from "next/link";
import { Avatar } from "@/components/profile/avatar";
import type { Person, StoryAuthor } from "@/lib/types";

const item = "flex w-20 flex-col items-center gap-2 py-1 text-center text-sm";

/** Bandeau du fil. L'anneau doré signale une story pas encore vue ; aucune photo n'est chargée d'avance. */
export function StoryBar({ me, authors }: { me: Person; authors: StoryAuthor[] }) {
  return (
    <section aria-label="Stories">
      <ul className="-mx-3 flex gap-1 overflow-x-auto px-3 sm:-mx-4 sm:px-4">
        <li className="shrink-0">
          <Link href="/story/nouvelle" className={item}>
            <span className="relative rounded-full border-2 border-transparent p-0.5">
              <Avatar person={me} size="shortcut" />
              <span className="absolute -bottom-0.5 -right-0.5 grid size-6 place-items-center rounded-full border-2 border-night bg-gold text-night">
                <Plus className="size-4" strokeWidth={2.5} aria-hidden />
              </span>
            </span>
            <span className="leading-tight">Créer une story</span>
          </Link>
        </li>
        {authors.map((author) => (
          <li key={author.id} className="shrink-0">
            <Link href={`/stories/${author.username}`} className={item} aria-label={`${author.id === me.id ? "Votre story" : `Story de ${author.display_name}`}${author.unseen ? ", nouvelle" : ""}`}>
              <span className={`rounded-full border-2 p-0.5 ${author.unseen ? "border-gold" : "border-[#3b352c]"}`}>
                <Avatar person={author} size="shortcut" />
              </span>
              <span className="w-full truncate">{author.id === me.id ? "Votre story" : author.display_name}</span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
