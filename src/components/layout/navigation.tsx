"use client";

import { House, Search, ShieldCheck, SquarePen, UserRound, UserRoundPlus, Settings } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Wordmark } from "@/components/ui/brand";

/** Barre inférieure sur téléphone, colonne latérale sur ordinateur. */
export function Navigation({ username, requests, reports }: { username: string; requests: number; reports: number | null }) {
  const pathname = usePathname();
  const items = [
    { href: "/fil", label: "Fil", Icon: House },
    { href: "/recherche", label: "Recherche", Icon: Search },
    { href: "/publier", label: "Publier", Icon: SquarePen },
    { href: "/demandes", label: "Demandes", Icon: UserRoundPlus, badge: requests },
    { href: `/u/${username}`, label: "Profil", Icon: UserRound },
  ];
  // Sur téléphone, la modération s'ouvre depuis l'en-tête (voir le layout).
  const secondary = [
    ...(reports === null ? [] : [{ href: "/moderation", label: reports ? `Modération (${reports})` : "Modération", Icon: ShieldCheck }]),
    { href: "/parametres", label: "Paramètres", Icon: Settings },
  ];
  return (
    <nav
      aria-label="Navigation principale"
      className="fixed inset-x-0 bottom-0 z-20 border-t border-[#2f2a23] bg-night pb-[env(safe-area-inset-bottom)] lg:sticky lg:top-0 lg:h-dvh lg:w-60 lg:shrink-0 lg:border-t-0 lg:py-8"
    >
      <Link href="/fil" className="mb-8 hidden px-4 text-lg lg:block" aria-label="VELORA, fil">
        <Wordmark />
      </Link>
      <ul className="mx-auto flex max-w-xl lg:flex-col lg:gap-1">
        {items.map(({ href, label, Icon, badge }) => {
          const active = pathname === href;
          return (
            <li key={href} className="flex-1">
              <Link
                href={href}
                aria-current={active ? "page" : undefined}
                className={`flex min-h-14 flex-col items-center justify-center gap-1 text-[0.7rem] transition-colors lg:min-h-12 lg:flex-row lg:justify-start lg:gap-4 lg:rounded-full lg:px-4 lg:text-base ${active ? "text-gold" : "text-[#a89f8f] hover:text-ivory"}`}
              >
                <span className="relative">
                  <Icon className="size-[1.35rem]" strokeWidth={active ? 2.25 : 1.75} aria-hidden />
                  {badge ? <span className="absolute -right-1.5 -top-1 size-2.5 rounded-full bg-gold" aria-hidden /> : null}
                </span>
                {label}
                {badge ? <span className="sr-only">({badge} en attente)</span> : null}
              </Link>
            </li>
          );
        })}
        {secondary.map(({ href, label, Icon }) => (
          <li key={href} className="hidden lg:block">
            <Link
              href={href}
              aria-current={pathname === href ? "page" : undefined}
              className={`flex min-h-12 items-center gap-4 rounded-full px-4 ${pathname === href ? "text-gold" : "text-[#a89f8f] hover:text-ivory"}`}
            >
              <Icon className="size-[1.35rem]" strokeWidth={1.75} aria-hidden />
              {label}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}
