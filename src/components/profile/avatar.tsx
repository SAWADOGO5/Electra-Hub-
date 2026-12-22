import { BadgeCheck } from "lucide-react";
import { profileImageUrl } from "@/lib/media";
import type { Person } from "@/lib/types";

const SIZES = { sm: "size-9 text-sm", md: "size-11 text-base", shortcut: "size-16 text-2xl", lg: "size-24 text-3xl" } as const;

/* Les images sont déjà compressées à l'envoi : next/image n'apporterait qu'un coût serveur. */
export function Avatar({ person, size = "md" }: { person: Pick<Person, "display_name" | "avatar_path">; size?: keyof typeof SIZES }) {
  const className = `${SIZES[size]} shrink-0 rounded-full`;
  return person.avatar_path ? (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={profileImageUrl(person.avatar_path)} alt="" loading="lazy" decoding="async" className={`${className} bg-raised object-cover`} />
  ) : (
    <span aria-hidden className={`${className} grid place-items-center border border-accent bg-raised font-display uppercase text-accent`}>
      {[...person.display_name][0] ?? "·"}
    </span>
  );
}

export function PersonName({ person }: { person: Person }) {
  return (
    <span className="inline-flex min-w-0 max-w-full items-center gap-1 font-semibold">
      <span className="truncate">{person.display_name}</span>
      {person.is_verified && <BadgeCheck className="size-4 shrink-0 text-accent" aria-label="Compte vérifié" />}
    </span>
  );
}
