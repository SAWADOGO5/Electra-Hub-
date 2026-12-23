"use client";

import { Bell, Bookmark, Clapperboard, Gift, House, LayoutGrid, LifeBuoy, MessageCircle, Plus, Search, Settings, ShieldCheck, Store, UserRound, UserRoundPlus } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { getBadges } from "@/actions/notifications";
import { Wordmark } from "@/components/ui/brand";
import { playSound, unlockSounds, type Sound } from "@/lib/sounds";
import type { Badges } from "@/lib/types";

type Props = Badges & { username: string; reports: number | null };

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

/** Barre inférieure sur téléphone, colonne latérale sur ordinateur. */
export function Navigation({ username, reports, ...counts }: Props) {
  const pathname = usePathname();
  const { requests, unread, messages } = useBadges(counts);
  useArrivalSound(unread, "notification");
  useArrivalSound(messages, "message");
  useUnlockedSounds();
  const items = [
    { href: "/fil", label: "Accueil", Icon: House },
    { href: "/messages", label: "Messages", Icon: MessageCircle, badge: messages },
    { href: "/publier", label: "Publier", Icon: Plus, main: true },
    { href: "/notifications", label: "Notifications", Icon: Bell, badge: unread },
    { href: "/menu", label: "Menu", Icon: LayoutGrid, badge: requests },
  ];
  // Sur téléphone, ces pages s'ouvrent depuis l'en-tête ou le menu.
  const secondary = [
    { href: "/reels", label: "Réels", Icon: Clapperboard },
    { href: "/marche", label: "Marché", Icon: Store },
    { href: "/recherche", label: "Recherche", Icon: Search },
    { href: "/demandes", label: requests ? `Demandes (${requests})` : "Demandes", Icon: UserRoundPlus },
    { href: "/parrainage", label: "Inviter des amis", Icon: Gift },
    { href: `/u/${username}`, label: "Profil", Icon: UserRound },
    { href: "/enregistrements", label: "Enregistrements", Icon: Bookmark },
    ...(reports === null ? [] : [{ href: "/moderation", label: reports ? `Modération (${reports})` : "Modération", Icon: ShieldCheck }]),
    { href: "/parametres", label: "Paramètres", Icon: Settings },
    { href: "/aide", label: "Aide et contact", Icon: LifeBuoy },
  ];
  return (
    <nav
      aria-label="Navigation principale"
      className="fixed inset-x-0 bottom-0 z-20 border-t border-[#2f2a23] bg-night pb-[env(safe-area-inset-bottom)] lg:sticky lg:top-0 lg:h-dvh lg:w-60 lg:shrink-0 lg:overflow-y-auto lg:border-t-0 lg:py-8"
    >
      <Link href="/fil" className="mb-8 hidden px-4 text-lg lg:block" aria-label="VELORA, accueil">
        <Wordmark />
      </Link>
      <ul className="mx-auto flex max-w-xl lg:flex-col lg:gap-1">
        {items.map(({ href, label, Icon, badge, main }) => {
          const active = pathname === href || pathname.startsWith(`${href}/`) || (href === "/messages" && pathname.startsWith("/groupes/"));
          return (
            <li key={href} className="min-w-0 flex-1">
              <Link
                href={href}
                aria-current={active ? "page" : undefined}
                className={`flex min-h-15 flex-col items-center justify-center gap-1 text-[0.68rem] transition-colors lg:min-h-12 lg:flex-row lg:justify-start lg:gap-4 lg:rounded-full lg:px-4 lg:text-base ${active ? "text-gold" : "text-[#a89f8f] hover:text-ivory"}`}
              >
                <span className={`relative ${main ? "grid size-7 place-items-center rounded-full bg-gold text-night lg:-mx-0.5" : ""}`}>
                  <Icon className={main ? "size-5" : "size-6"} strokeWidth={active || main ? 2.25 : 1.6} aria-hidden />
                  {badge ? (
                    <span
                      className="absolute -right-2.5 -top-1.5 grid h-[1.1rem] min-w-[1.1rem] place-items-center rounded-full bg-ruby px-1 text-[0.65rem] font-bold leading-none text-night"
                      aria-hidden
                    >
                      {badge > 99 ? "99+" : badge}
                    </span>
                  ) : null}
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
              <Icon className="size-6" strokeWidth={1.6} aria-hidden />
              {label}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}
