import { Pencil } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import { formatCount } from "@/lib/locale";
import { profileImageUrl } from "@/lib/media";
import type { Person } from "@/lib/types";
import { Avatar } from "./avatar";
import { LongText } from "./long-text";
import { ImagePicker } from "./settings-forms";

type Props = {
  person: Person;
  cover: string | null;
  title: ReactNode;
  subtitle: ReactNode;
  counts: [number, string][];
  bio: string;
  /** Pour le propriétaire : changer les photos sur place, et ouvrir la page de modification. */
  edit?: { me: string; page?: string; href: string } | null;
  notice?: ReactNode;
  actions?: ReactNode;
  children?: ReactNode;
};

/** En-tête commun aux profils et aux pages : couverture, photo ronde au centre, nom, boutons. */
export function ProfileHeader({ person, cover, title, subtitle, counts, bio, edit = null, notice, actions, children }: Props) {
  const target = edit && { me: edit.me, ...(edit.page ? { page: edit.page } : {}) };
  return (
    <section className="sheet sheet-wide overflow-hidden border-t-0">
      <div className="relative h-52 bg-gradient-to-br from-line to-raised sm:h-64">
        {cover && (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={profileImageUrl(cover)} alt="" className="size-full object-cover" />
        )}
        {edit && (
          <Link href={edit.href} aria-label="Modifier" className="absolute right-3 top-3 grid size-11 place-items-center rounded-full bg-black/45 text-white">
            <Pencil className="size-5" aria-hidden />
          </Link>
        )}
        {target && (
          <span className="absolute bottom-10 right-3">
            <ImagePicker {...target} kind="cover" label="Changer la couverture" icon />
          </span>
        )}
      </div>
      <div className="relative -mt-7 flow-root rounded-t-[1.75rem] bg-surface px-4 pb-4 sm:px-6">
        <div className="relative mx-auto -mt-20 w-fit rounded-full border-4 border-surface bg-surface">
          <Avatar person={person} size="xl" />
          {target && (
            <span className="absolute bottom-0 right-0 rounded-full border-4 border-surface">
              <ImagePicker {...target} kind="avatar" label="Changer la photo" icon />
            </span>
          )}
        </div>
        <div className="mt-2 text-center">
          <h1 className="flex flex-wrap items-center justify-center gap-2 break-words font-display text-2xl">{title}</h1>
          <p className="text-muted">{subtitle}</p>
          <p className="mt-2 font-semibold">
            {counts.map(([n, label], i) => (
              <span key={label}>
                {i > 0 && " · "}
                {formatCount(n)} {label}
                {n > 1 && "s"}
              </span>
            ))}
          </p>
        </div>
        {notice}
        {bio && <LongText text={bio} />}
        {actions && (
          <div className="mt-4 flex flex-wrap gap-2 [&>*]:grow [&>*]:basis-32 [&>span]:items-stretch [&_a]:rounded-xl [&_button]:rounded-xl">{actions}</div>
        )}
        {children}
      </div>
    </section>
  );
}

const VIEWS = [
  ["", "Tous"],
  ["photos", "Photos"],
  ["reels", "Réels"],
] as const;
export type MediaView = "photos" | "reels";
export const mediaView = (value: unknown): MediaView | null => (value === "photos" || value === "reels" ? value : null);
const SHOP_VIEW = ["boutique", "Boutique"] as const;

export function ProfileTabs({ base, active, shop = false }: { base: string; active: MediaView | "boutique" | null; shop?: boolean }) {
  return (
    <nav aria-label="Publications" className="-mx-1 mt-4 flex gap-1 overflow-x-auto">
      {(shop ? [SHOP_VIEW, ...VIEWS] : VIEWS).map(([view, label]) => {
        const on = (active ?? "") === view;
        return (
          <Link
            key={view}
            href={view ? `${base}?vue=${view}` : base}
            scroll={false}
            aria-current={on ? "page" : undefined}
            className={`grid min-h-11 shrink-0 place-items-center rounded-full px-5 font-semibold ${on ? "bg-accent/15 text-accent" : "text-muted hover:bg-raised"}`}
          >
            {label}
          </Link>
        );
      })}
    </nav>
  );
}

/** « En un coup d'œil » : une icône et une information par ligne. */
export function Glance({ children }: { children: ReactNode }) {
  return (
    <section aria-labelledby="coup-doeil" className="mt-4">
      <h2 id="coup-doeil" className="font-display text-lg">
        En un coup d&apos;œil
      </h2>
      <ul className="mt-1 [&_svg]:size-6 [&_svg]:shrink-0 [&_svg]:text-muted [&>li]:flex [&>li]:min-h-11 [&>li]:items-center [&>li]:gap-4">{children}</ul>
    </section>
  );
}
