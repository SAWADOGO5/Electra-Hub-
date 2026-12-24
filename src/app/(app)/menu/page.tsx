import { BadgeCheck, Bell, Bookmark, ChartNoAxesColumn, CirclePlus, Clapperboard, Flag, Gift, LifeBuoy, Megaphone, MessageCircle, Newspaper, Phone, Search, Settings, ShieldCheck, SquarePen, Store, UserRoundPlus, Users, UsersRound, type LucideIcon } from "lucide-react";
import Link from "next/link";
import { SignOutForm } from "@/components/notifications/push";
import { LegalLinks } from "@/components/legal/legal";
import { Avatar, PersonName } from "@/components/profile/avatar";
import { GEMS, type Gem } from "@/components/ui/gems";
import { SubmitButton } from "@/components/ui/button";
import { countFollowRequests, countNotifications, countReports, countUnreadConversations, getFollowing } from "@/lib/queries";
import { requireMember } from "@/lib/session";

export const metadata = { title: "Menu" };

type Card = { href: string; label: string; Icon: LucideIcon; gem: Gem; count?: number | null };

export default async function MenuPage() {
  const me = await requireMember();
  const [following, requests, unread, messages, reports] = await Promise.all([
    getFollowing(me.id, 12),
    countFollowRequests(me.id),
    countNotifications(me.id),
    countUnreadConversations(),
    me.role ? countReports() : 0,
  ]);
  // Uniquement des fonctions qui marchent : ajouter une carte quand la page existe.
  const cards: Card[] = [
    { href: "/marche", label: "Marché", Icon: Store, gem: "gold" },
    { href: "/reels", label: "Réels", Icon: Clapperboard, gem: "sapphire" },
    { href: "/story/nouvelle", label: "Créer une story", Icon: CirclePlus, gem: "amethyst" },
    { href: "/pages", label: "Pages", Icon: Flag, gem: "emerald" },
    { href: "/statistiques", label: "Statistiques", Icon: ChartNoAxesColumn, gem: "amethyst" },
    { href: "/fil?vue=actualites", label: "Actualités", Icon: Newspaper, gem: "ruby" },
    { href: "/messages", label: "Messages", Icon: MessageCircle, gem: "emerald", count: messages },
    { href: "/groupes/nouveau", label: "Nouveau groupe", Icon: UsersRound, gem: "sapphire" },
    { href: "/numero", label: "Trouver par numéro", Icon: Phone, gem: "turquoise" },
    { href: "/parrainage", label: "Inviter des amis", Icon: Gift, gem: "amber" },
    { href: "/fil?vue=abonnements", label: "Abonnements", Icon: Users, gem: "sapphire" },
    { href: "/recherche", label: "Trouver des personnes", Icon: Search, gem: "turquoise" },
    { href: "/enregistrements", label: "Enregistrements", Icon: Bookmark, gem: "amber" },
    { href: "/notifications", label: "Notifications", Icon: Bell, gem: "ruby", count: unread },
    { href: "/demandes", label: "Demandes", Icon: UserRoundPlus, gem: "amethyst", count: requests },
    { href: "/publier", label: "Nouvelle publication", Icon: SquarePen, gem: "gold" },
    { href: "/promouvoir", label: "Publicités", Icon: Megaphone, gem: "ruby" },
    { href: "/verification", label: me.is_verified ? "Compte vérifié" : "Vérification", Icon: BadgeCheck, gem: "emerald" },
    ...(me.role ? [{ href: "/moderation", label: "Modération", Icon: ShieldCheck, gem: "sapphire", count: reports } satisfies Card] : []),
    { href: "/parametres", label: "Paramètres", Icon: Settings, gem: "turquoise" },
    { href: "/aide", label: "Aide et contact", Icon: LifeBuoy, gem: "gold" },
  ];
  return (
    <div className="space-y-6">
      <h1 className="sr-only">Menu</h1>
      <Link href={`/u/${me.username}`} className="sheet flex items-center gap-3 p-4">
        <Avatar person={me} />
        <span className="min-w-0">
          <PersonName person={me} />
          <span className="block text-sm text-muted">Voir mon profil</span>
        </span>
      </Link>

      {following.length > 0 && (
        <section aria-labelledby="shortcuts" className="space-y-3">
          <h2 id="shortcuts" className="px-1 text-muted">
            Vos raccourcis
          </h2>
          <ul className="-mx-3 flex gap-1 overflow-x-auto px-3 pb-1 sm:-mx-4 sm:px-4">
            {following.map((person) => (
              <li key={person.id} className="shrink-0">
                <Link href={`/u/${person.username}`} className="flex w-20 flex-col items-center gap-2 py-1 text-center text-sm">
                  <Avatar person={person} size="shortcut" />
                  <span className="w-full truncate">{person.display_name}</span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}

      <nav aria-label="Toutes les fonctions">
        <ul className="grid grid-cols-2 gap-3">
          {cards.map(({ href, label, Icon, gem, count }) => (
            <li key={href}>
              <Link href={href} className="sheet flex h-full min-h-28 flex-col justify-between gap-3 p-4 transition-colors hover:border-accent">
                <span className="flex items-center justify-between">
                  <span className={`grid size-11 place-items-center rounded-2xl border ${GEMS[gem]}`}>
                    <Icon className="size-6" strokeWidth={1.6} aria-hidden />
                  </span>
                  {count ? (
                    <span className="grid min-w-6 place-items-center rounded-full bg-ruby px-1.5 text-sm font-semibold text-surface">{count}</span>
                  ) : null}
                </span>
                <span className="leading-tight">{label}</span>
              </Link>
            </li>
          ))}
        </ul>
      </nav>

      <section className="space-y-1 px-1 text-sm text-muted">
        <h2 className="text-text">En préparation</h2>
        <p>Appels et paiement automatique. Ces fonctions ne sont pas encore ouvertes.</p>
      </section>

      <SignOutForm>
        <SubmitButton variant="line" className="w-full">
          Se déconnecter
        </SubmitButton>
      </SignOutForm>
      <LegalLinks className="px-1" />
    </div>
  );
}
