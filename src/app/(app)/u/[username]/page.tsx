import { Lock, MessageCircle, Settings, Store } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { PostList } from "@/components/posts/post-list";
import { ItemMenu } from "@/components/posts/post-menu";
import { Avatar, PersonName } from "@/components/profile/avatar";
import { RelationButton } from "@/components/profile/relation-button";
import { buttonClass } from "@/components/ui/button-class";
import { EmptyState } from "@/components/ui/states";
import { countryName, formatCount } from "@/lib/locale";
import { profileImageUrl } from "@/lib/media";
import { SellerScore } from "@/components/market/score";
import { getPosts, getSellerSummary } from "@/lib/queries";
import { PROFILE_COLUMNS, requireMember } from "@/lib/session";
import { createClient } from "@/lib/supabase/server";
import type { Profile } from "@/lib/types";

type Props = { params: Promise<{ username: string }> };

export async function generateMetadata({ params }: Props) {
  return { title: `@${decodeURIComponent((await params).username)}` };
}

export default async function ProfilePage({ params }: Props) {
  const username = decodeURIComponent((await params).username).toLowerCase();
  const me = await requireMember();
  const supabase = await createClient();
  const { data, error } = await supabase.from("profiles").select(PROFILE_COLUMNS).eq("username", username).maybeSingle();
  if (error) throw new Error("Profil indisponible");
  if (!data) notFound();
  const person = data as Profile;
  const isMe = person.id === me.id;

  const [follow, block, shop] = await Promise.all([
    supabase.from("follows").select("status").match({ follower_id: me.id, following_id: person.id }).maybeSingle(),
    supabase.from("blocks").select("blocked_id").match({ blocker_id: me.id, blocked_id: person.id }).maybeSingle(),
    getSellerSummary(person.id),
  ]);
  const status = follow.data?.status as "pending" | "accepted" | undefined;
  const blocked = Boolean(block.data);
  const locked = !isMe && person.is_private && status !== "accepted";
  const source = { kind: "author", authorId: person.id } as const;
  const first = blocked || locked ? null : await getPosts(source);

  return (
    <div className="space-y-4">
      <section className="sheet overflow-hidden">
        <div className="h-32 bg-raised sm:h-44">
          {person.cover_path && (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={profileImageUrl(person.cover_path)} alt="" className="size-full object-cover" />
          )}
        </div>
        <div className="space-y-4 px-4 pb-5 sm:px-6">
          <div className="-mt-12 flex flex-wrap items-end justify-between gap-3">
            <span className="rounded-full border-4 border-surface bg-surface">
              <Avatar person={person} size="lg" />
            </span>
            <div className="flex flex-wrap items-center gap-2">
              {isMe ? (
                <Link href="/parametres" className={buttonClass("line")}>
                  <Settings className="size-4" aria-hidden />
                  Modifier
                </Link>
              ) : blocked ? (
                <RelationButton action="unblock" personId={person.id} label="Débloquer" />
              ) : status === "accepted" ? (
                <RelationButton action="unfollow" personId={person.id} label="Abonné" />
              ) : status === "pending" ? (
                <RelationButton action="unfollow" personId={person.id} label="Demande envoyée" />
              ) : (
                <RelationButton action="follow" personId={person.id} label="S'abonner" variant="gold" />
              )}
              {!isMe && !blocked && (
                <Link href={`/messages/${person.username}`} className={buttonClass("line")}>
                  <MessageCircle className="size-4" aria-hidden />
                  Message
                </Link>
              )}
            </div>
          </div>
          <div>
            <h1 className="flex items-center gap-2 font-display text-2xl">
              <PersonName person={person} />
              {person.is_private && <Lock className="size-4 text-muted" aria-label="Compte privé" />}
            </h1>
            <p className="text-muted">
              @{person.username}
              {person.country && ` · ${countryName(person.country)}`}
            </p>
          </div>
          {person.bio && (
            <p dir="auto" className="whitespace-pre-wrap break-words leading-relaxed">
              {person.bio}
            </p>
          )}
          <dl className="flex flex-wrap gap-x-6 gap-y-1">
            {(
              [
                ["Publication", person.posts_count],
                ["Abonné", person.followers_count],
                ["Abonnement", person.following_count],
              ] as const
            ).map(([label, value]) => (
              <div key={label} className="flex flex-row-reverse gap-1.5">
                <dt className="text-muted">
                  {label}
                  {value > 1 && "s"}
                </dt>
                <dd className="font-semibold">{formatCount(value)}</dd>
              </div>
            ))}
          </dl>
          {shop && (shop.listings > 0 || shop.reviews > 0) && (
            <Link href={`/marche/vendeur/${person.username}`} className="flex min-h-11 items-center gap-3 rounded-xl border border-line px-4 py-3 hover:border-accent">
              <Store className="size-5 shrink-0 text-accent" aria-hidden />
              <span className="min-w-0">
                <span className="block font-semibold">
                  Marché : {shop.listings} annonce{shop.listings > 1 && "s"}
                </span>
                <SellerScore summary={shop} />
              </span>
            </Link>
          )}
          {!isMe && (
            <div className="flex flex-wrap items-center gap-2 border-t border-line pt-3">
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
        </div>
      </section>

      {first ? (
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
