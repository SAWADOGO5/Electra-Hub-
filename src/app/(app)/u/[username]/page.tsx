import { CirclePlus, Flag, Languages, Lock, MapPin, Megaphone, MessageCircle, Newspaper, SquarePen, Store } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { MediaGrid } from "@/components/posts/media-grid";
import { PostList } from "@/components/posts/post-list";
import { ItemMenu } from "@/components/posts/post-menu";
import { PersonName } from "@/components/profile/avatar";
import { Glance, mediaView, ProfileHeader, ProfileTabs } from "@/components/profile/profile-header";
import { RelationButton } from "@/components/profile/relation-button";
import { buttonClass } from "@/components/ui/button-class";
import { EmptyState } from "@/components/ui/states";
import { countryName, formatCount, LANGUAGES } from "@/lib/locale";
import { SellerScore } from "@/components/market/score";
import { getMyPages, getPosts, getSellerSummary } from "@/lib/queries";
import { PROFILE_COLUMNS, requireMember } from "@/lib/session";
import { createClient } from "@/lib/supabase/server";
import type { Profile } from "@/lib/types";

type Props = { params: Promise<{ username: string }>; searchParams: Promise<{ vue?: unknown }> };

export async function generateMetadata({ params }: Props) {
  return { title: `@${decodeURIComponent((await params).username)}` };
}

export default async function ProfilePage({ params, searchParams }: Props) {
  const view = mediaView((await searchParams).vue);
  const username = decodeURIComponent((await params).username).toLowerCase();
  const me = await requireMember();
  const supabase = await createClient();
  const { data, error } = await supabase.from("profiles").select(PROFILE_COLUMNS).eq("username", username).maybeSingle();
  if (error) throw new Error("Profil indisponible");
  if (!data) notFound();
  const person = data as Profile;
  const isMe = person.id === me.id;

  const [follow, block, shop, owned] = await Promise.all([
    supabase.from("follows").select("status").match({ follower_id: me.id, following_id: person.id }).maybeSingle(),
    supabase.from("blocks").select("blocked_id").match({ blocker_id: me.id, blocked_id: person.id }).maybeSingle(),
    getSellerSummary(person.id),
    getMyPages(person.id),
  ]);
  const status = follow.data?.status as "pending" | "accepted" | undefined;
  const blocked = Boolean(block.data);
  const locked = !isMe && person.is_private && status !== "accepted";
  const source = { kind: "author", authorId: person.id, ...(view ? { only: view } : {}) } as const;
  const language = LANGUAGES.find((l) => l.code === person.language)?.label;
  const pages = owned.filter((p) => !p.removed_at);
  const first = blocked || locked ? null : await getPosts(source);

  return (
    <div className="space-y-4">
      <ProfileHeader
        person={person}
        cover={person.cover_path}
        title={
          <>
            <PersonName person={person} />
            {person.is_private && <Lock className="size-4 text-muted" aria-label="Compte privé" />}
          </>
        }
        subtitle={`@${person.username}`}
        counts={[
          [person.followers_count, "abonné"],
          [person.following_count, "abonnement"],
        ]}
        bio={person.bio}
        edit={isMe ? { me: me.id, href: "/parametres/profil" } : null}
        actions={
          isMe ? (
            <>
              <Link href="/publier" className={buttonClass()}>
                <SquarePen className="size-5" aria-hidden />
                Publier
              </Link>
              <Link href="/promouvoir" className={buttonClass("soft")}>
                <Megaphone className="size-5" aria-hidden />
                Promouvoir
              </Link>
              <Link href="/story/nouvelle" className={buttonClass("soft", "basis-full!")}>
                <CirclePlus className="size-5" aria-hidden />
                Ajouter à la story
              </Link>
            </>
          ) : (
            <>
              {blocked ? (
                <RelationButton action="unblock" personId={person.id} label="Débloquer" variant="soft" />
              ) : status === "accepted" ? (
                <RelationButton action="unfollow" personId={person.id} label="Abonné" variant="soft" />
              ) : status === "pending" ? (
                <RelationButton action="unfollow" personId={person.id} label="Demande envoyée" variant="soft" />
              ) : (
                <RelationButton action="follow" personId={person.id} label="S'abonner" variant="gold" />
              )}
              {!blocked && (
                <Link href={`/messages/${person.username}`} className={buttonClass("soft")}>
                  <MessageCircle className="size-5" aria-hidden />
                  Message
                </Link>
              )}
            </>
          )
        }
      >
        {first && <ProfileTabs base={`/u/${person.username}`} active={view} />}
        <Glance>
          {language && (
            <li>
              <Languages aria-hidden />
              Parle {language}
            </li>
          )}
          {person.country && (
            <li>
              <MapPin aria-hidden />
              {countryName(person.country)}
            </li>
          )}
          <li>
            <Newspaper aria-hidden />
            {formatCount(person.posts_count)} publication{person.posts_count > 1 && "s"}
          </li>
          {pages.map((page) => (
            <li key={page.id}>
              <Flag aria-hidden />
              <Link href={`/pages/${page.id}`} className="min-w-0 truncate font-semibold">
                {page.name}
              </Link>
            </li>
          ))}
          {shop && (shop.listings > 0 || shop.reviews > 0) && (
            <li>
              <Store aria-hidden />
              <Link href={`/marche/vendeur/${person.username}`} className="min-w-0 py-1">
                <span className="block font-semibold">
                  Marché : {shop.listings} annonce{shop.listings > 1 && "s"}
                </span>
                <SellerScore summary={shop} />
              </Link>
            </li>
          )}
        </Glance>
        {!isMe && (
          <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-line pt-3">
            {!blocked && (
              <RelationButton
                action="block"
                personId={person.id}
                label="Bloquer"
                variant="quiet"
                confirm={`Bloquer @${person.username} ? Vous ne verrez plus vos publications respectives et les abonnements seront supprimés.`}
              />
            )}
            <ItemMenu target="profile_id" id={person.id} canReport />
          </div>
        )}
      </ProfileHeader>

      {first && view ? (
        <MediaGrid key={view} first={first} source={source} empty={<EmptyState title={view === "photos" ? "Aucune photo" : "Aucun réel"} />} />
      ) : first ? (
        <PostList
          key={first.items[0]?.id ?? "vide"}
          first={first}
          source={source}
          me={me.id}
          empty={
            <EmptyState
              title={isMe ? "Vous n'avez encore rien publié" : "Aucune publication visible"}
              action={
                isMe && (
                  <Link href="/publier" className={buttonClass()}>
                    Publier
                  </Link>
                )
              }
            />
          }
        />
      ) : (
        <div className="sheet">
          <EmptyState title={blocked ? "Vous avez bloqué ce membre" : "Ce compte est privé"}>
            {blocked ? "Débloquez-le pour revoir ses publications." : "Abonnez-vous pour demander à voir ses publications."}
          </EmptyState>
        </div>
      )}
    </div>
  );
}
