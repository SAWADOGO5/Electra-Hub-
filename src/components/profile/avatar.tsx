import { GEMS, gemFor } from "@/components/ui/gems";
import { profileImageUrl } from "@/lib/media";
import type { Person } from "@/lib/types";

const SIZES = { sm: "size-9 text-sm", md: "size-11 text-base", shortcut: "size-16 text-2xl", lg: "size-24 text-3xl", xl: "size-36 text-5xl" } as const;

/* Les images sont déjà compressées à l'envoi : next/image n'apporterait qu'un coût serveur. */
export function Avatar({ person, size = "md" }: { person: Pick<Person, "display_name" | "avatar_path">; size?: keyof typeof SIZES }) {
  const className = `${SIZES[size]} shrink-0 rounded-full`;
  return person.avatar_path ? (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={profileImageUrl(person.avatar_path)} alt="" loading="lazy" decoding="async" className={`${className} bg-raised object-cover`} />
  ) : (
    <span aria-hidden className={`${className} grid place-items-center border font-display uppercase ${GEMS[gemFor(person.display_name)]}`}>
      {[...person.display_name][0] ?? "·"}
    </span>
  );
}

/** Sceau vert émeraude, coche blanche : la marque des comptes vérifiés. */
export function VerifiedBadge({ className = "size-[1.15rem]", label }: { className?: string; label?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={`${className} shrink-0`} role={label ? "img" : undefined} aria-label={label} aria-hidden={!label}>
      <path
        fill="#0f9d63"
        d="M3.85 8.62a4 4 0 0 1 4.78-4.77 4 4 0 0 1 6.74 0 4 4 0 0 1 4.78 4.78 4 4 0 0 1 0 6.74 4 4 0 0 1-4.77 4.78 4 4 0 0 1-6.75 0 4 4 0 0 1-4.78-4.77 4 4 0 0 1 0-6.76"
      />
      <path d="m16 9-5.5 5.5L8 12" fill="none" stroke="#fff" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export function PersonName({ person }: { person: Person }) {
  return (
    <span className="inline-flex min-w-0 max-w-full items-center gap-1 font-semibold">
      <span className="truncate">{person.display_name}</span>
      {person.is_verified && <VerifiedBadge label="Compte vérifié" />}
    </span>
  );
}
