"use client";

import { Bell, Bookmark, Clapperboard, Gift, House, LayoutGrid, LifeBuoy, Megaphone, Menu, MessageCircle, Plus, Search, Settings, ShieldCheck, SquarePlus, Store, UserRound, UserRoundPlus } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { getBadges } from "@/actions/notifications";
import { Avatar } from "@/components/profile/avatar";
import { Wordmark } from "@/components/ui/brand";
import { playSound, unlockSounds, type Sound } from "@/lib/sounds";
import type { Badges, Person } from "@/lib/types";

type Props = Badges & { me: Person; reports: number | null };

/** À émettre après une lecture : les pastilles se mettent à jour aussitôt. */
export const REFRESH_BADGES = "velora-pastilles";

const REFRESH_EVERY = 60_000;

/**
 * Relit les pastilles au plus une fois par minute, tant que l'application est
 * à l'écran : aucune donnée mobile n'est consommée en veille.
 */
function useBadges(server: Badges): Badges {
  const { requests, unread, messages } = server;
  const pathname = usePathname();
  const base = `${requests}/${unread}/${messages}`;
  const [live, setLive] = useState({ base, requests, unread, messages });
  const last = useRef(0);
  useEffect(() => {
    last.current ||= Date.now();
    const refresh = (now = false) => {
      if (document.visibilityState !== "visible" || (!now && Date.now() - last.current < REFRESH_EVERY)) return;
      last.current = Date.now();
      getBadges()
        .then((badges) => badges && setLive({ base, ...badges }))
        .catch(() => {});
    };
    refresh();
    const check = () => refresh();
    // Le téléphone vient de recevoir une notification alors que VELORA est à l'écran.
    const received = () => refresh(true);
    document.addEventListener("visibilitychange", check);
    navigator.serviceWorker?.addEventListener("message", received);
    window.addEventListener(REFRESH_BADGES, received);
    const timer = setInterval(check, 10_000);
    return () => {
      clearInterval(timer);
      window.removeEventListener(REFRESH_BADGES, received);
      document.removeEventListener("visibilitychange", check);
      navigator.serviceWorker?.removeEventListener("message", received);
    };
  }, [pathname, base]);
  // Une valeur plus récente envoyée par le serveur l'emporte.
  return live.base === base ? live : { requests, unread, messages };
}

/** Un son quand une nouveauté arrive pendant que l'application est ouverte. */
function useArrivalSound(unread: number, sound: Sound) {
  const before = useRef(unread);
  useEffect(() => {
    if (unread > before.current) void playSound(sound);
    before.current = unread;
  }, [unread, sound]);
}

function useUnlockedSounds() {
  useEffect(() => {
    const unlock = () => void unlockSounds();
    document.addEventListener("click", unlock, true);
    document.addEventListener("keydown", unlock, true);
    return () => {
      document.removeEventListener("click", unlock, true);
      document.removeEventListener("keydown", unlock, true);
    };
  }, []);
}

function Count({ value }: { value: number }) {
  if (!value) return null;
  return (
    <>
      <span
        className="absolute -right-2.5 -top-1.5 grid h-[1.1rem] min-w-[1.1rem] place-items-center rounded-full bg-ruby px-1 text-[0.65rem] font-bold leading-none text-night"
        aria-hidden
      >
        {value > 99 ? "99+" : value}
      </span>
      <span className="sr-only">({value} en attente)</span>
    </>
  );
}

const top = "grid size-11 shrink-0 place-items-center rounded-full text-text";

/** Téléphone : barre du haut et barre d'icônes en bas. Ordinateur : colonne latérale. */
export function Navigation({ me, reports, ...counts }: Props) {
  const pathname = usePathname();
  const { requests, unread, messages } = useBadges(counts);
  useArrivalSound(unread, "notification");
  useArrivalSound(messages, "message");
  useUnlockedSounds();
  const profile = `/u/${me.username}`;
  const isActive = (href: string) => pathname === href || pathname.startsWith(`${href}/`) || (href === "/messages" && pathname.startsWith("/groupes/"));
  const bar = [
    { href: "/fil", label: "Accueil", Icon: House },
    { href: "/marche", label: "Marché", Icon: Store },
    { href: "/reels", label: "Réels", Icon: Clapperboard },
    { href: "/promouvoir", label: "Publicités", Icon: Megaphone },
    { href: "/notifications", label: "Notifications", Icon: Bell, badge: unread },
  ];
  const column = [
    { href: "/fil", label: "Accueil", Icon: House },
    { href: "/messages", label: "Messages", Icon: MessageCircle, badge: messages },
    { href: "/publier", label: "Publier", Icon: Plus },
    { href: "/notifications", label: "Notifications", Icon: Bell, badge: unread },
    { href: "/reels", label: "Réels", Icon: Clapperboard },
    { href: "/marche", label: "Marché", Icon: Store },
    { href: "/recherche", label: "Recherche", Icon: Search },
    { href: "/demandes", label: "Demandes", Icon: UserRoundPlus, badge: requests },
    { href: "/promouvoir", label: "Publicités", Icon: Megaphone },
    { href: "/parrainage", label: "Inviter des amis", Icon: Gift },
    { href: profile, label: "Profil", Icon: UserRound },
    { href: "/enregistrements", label: "Enregistrements", Icon: Bookmark },
    ...(reports === null ? [] : [{ href: "/moderation", label: "Modération", Icon: ShieldCheck, badge: reports }]),
    { href: "/menu", label: "Menu", Icon: LayoutGrid },
    { href: "/parametres", label: "Paramètres", Icon: Settings },
    { href: "/aide", label: "Aide et contact", Icon: LifeBuoy },
  ];
  return (
    <>
      <header className="flex min-h-16 items-center bg-night pr-1 lg:hidden">
        <Link href="/menu" aria-current={pathname === "/menu" ? "page" : undefined} className={top}>
          <span className="relative">
            <Menu className="size-7" strokeWidth={2} aria-hidden />
            <span className="sr-only">Menu</span>
            <Count value={requests + (reports ?? 0)} />
          </span>
        </Link>
        {/* La taille suit la largeur de l'écran : le nom reste entier, même en très grand texte. */}
        <Link href="/fil" aria-label="VELORA, accueil" className="ml-1 mr-auto flex min-w-0 items-center text-[min(4.6vw,1.35rem)]">
          <Wordmark tight />
        </Link>
        <Link href="/publier" className={top}>
          <SquarePlus className="size-7" strokeWidth={1.8} aria-hidden />
          <span className="sr-only">Publier</span>
        </Link>
        <Link href="/recherche" className={top}>
          <Search className="size-7" strokeWidth={1.8} aria-hidden />
          <span className="sr-only">Recherche</span>
        </Link>
        <Link href="/messages" className={top}>
          <span className="relative">
            <MessageCircle className="size-7" strokeWidth={1.8} aria-hidden />
            <span className="sr-only">Messages</span>
            <Count value={messages} />
          </span>
        </Link>
      </header>

      <nav aria-label="Navigation principale" className="fixed inset-x-0 bottom-0 z-20 border-t border-line bg-night pb-[env(safe-area-inset-bottom)] lg:hidden">
        <ul className="mx-auto flex max-w-xl">
          {bar.map(({ href, label, Icon, badge = 0 }) => (
            <li key={href} className="min-w-0 flex-1">
              <Link href={href} aria-current={isActive(href) ? "page" : undefined} className={`grid min-h-15 place-items-center ${isActive(href) ? "text-gold" : "text-text"}`}>
                <span className="relative">
                  <Icon className="size-7" strokeWidth={isActive(href) ? 2.4 : 1.7} fill={href === "/fil" && isActive(href) ? "currentColor" : "none"} aria-hidden />
                  <span className="sr-only">{label}</span>
                  <Count value={badge} />
                </span>
              </Link>
            </li>
          ))}
          <li className="min-w-0 flex-1">
            <Link href={profile} aria-current={pathname === profile ? "page" : undefined} aria-label="Mon profil" className="grid min-h-15 place-items-center">
              <span className={`rounded-full border-2 ${pathname === profile ? "border-gold" : "border-transparent"}`}>
                <Avatar person={me} size="sm" />
              </span>
            </Link>
          </li>
        </ul>
      </nav>

      <nav aria-label="Navigation principale" className="sticky top-0 hidden h-dvh w-60 shrink-0 overflow-y-auto bg-night py-8 lg:block">
        <Link href="/fil" className="mb-8 block px-4 text-lg" aria-label="VELORA, accueil">
          <Wordmark />
        </Link>
        <ul className="flex flex-col gap-1">
          {column.map(({ href, label, Icon, badge = 0 }) => (
            <li key={href}>
              <Link
                href={href}
                aria-current={isActive(href) ? "page" : undefined}
                className={`flex min-h-12 items-center gap-4 rounded-full px-4 ${isActive(href) ? "text-gold" : "text-muted hover:text-ivory"}`}
              >
                <span className="relative">
                  <Icon className="size-6" strokeWidth={isActive(href) ? 2.25 : 1.6} aria-hidden />
                  <Count value={badge} />
                </span>
                {label}
              </Link>
            </li>
          ))}
        </ul>
      </nav>
    </>
  );
}
