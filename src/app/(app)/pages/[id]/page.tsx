import { CalendarDays, ChartNoAxesColumn, Clapperboard, Globe, Clock, MapPin, Megaphone, MessageCircle, SquarePen, Store, Truck, UserRound } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { FollowPageButton } from "@/components/pages/page-forms";
import { ListingGrid } from "@/components/market/listing-grid";
import { SellerScore } from "@/components/market/score";
import { MediaGrid } from "@/components/posts/media-grid";
import { PostList } from "@/components/posts/post-list";
import { ItemMenu } from "@/components/posts/post-menu";
import { AboutLines } from "@/components/profile/about-lines";
import { Glance, mediaView, ProfileHeader, ProfileTabs } from "@/components/profile/profile-header";
import { buttonClass } from "@/components/ui/button-class";
import { EmptyState } from "@/components/ui/states";
import { PAGE_CATEGORIES, pagePerson } from "@/lib/pages";
import { getListings, getPage, getPosts, getSellerSummary, isFollowingPage, isShopOpen } from "@/lib/queries";
import { requireMember } from "@/lib/session";
import { cursorSchema } from "@/lib/validation";

type Props = { params: Promise<{ id: string }>; searchParams: Promise<{ vue?: unknown; avant?: unknown; suite?: unknown }> };
export const metadata = { title: "Page" };

export default async function MemberPagePage({ params, searchParams }: Props) {
  const query = await searchParams;
  const view = mediaView(query.vue);
  const { id } = await params;
  const me = await requireMember();
  const page = await getPage(id);
  if (!page) notFound();
  const mine = page.owner.id === me.id;
  const source = { kind: "page", pageId: page.id, ...(view ? { only: view } : {}) } as const;
  const inShop = page.is_shop && query.vue === "boutique";
  const before = cursorSchema.safeParse({ at: query.avant, id: query.suite }).data ?? null;
  const [first, following, open, products, summary] = await Promise.all([
    getPosts(source),
    mine ? false : isFollowingPage(page.id, me.id),
    page.is_shop && isShopOpen(page.owner.id),
    inShop ? getListings(mine ? { page: page.id, seller: me.id } : { page: page.id }, before) : null,
    page.is_shop ? getSellerSummary(page.owner.id) : null,
  ]);
  return (
    <div className="space-y-4">
      <ProfileHeader
        person={pagePerson(page)}
        cover={page.cover_path}
        title={page.name}
        subtitle={PAGE_CATEGORIES[page.category]}
        counts={[
          [page.followers_count, "abonné"],
          [page.posts_count, "publication"],
        ]}
        bio={page.bio}
        edit={mine && !page.removed_at ? { me: me.id, page: page.id, href: `/pages/${page.id}/modifier` } : null}
        notice={
          page.removed_at && (
            <p className="mt-3 rounded-xl border border-danger px-4 py-3 text-sm text-danger">
              Page retirée par la modération. Vous seul la voyez.{" "}
              <Link href={`/pages/${page.id}/modifier`} className="underline">
                La supprimer
              </Link>
            </p>
          )
        }
        actions={
          mine ? (
            !page.removed_at && (
              <>
                <Link href={`/publier?page=${page.id}`} className={buttonClass()}>
                  <SquarePen className="size-5" aria-hidden />
                  Publier
                </Link>
                {page.is_shop && (
                  <Link href="/marche/boutique" className={buttonClass("soft")}>
                    <Store className="size-5" aria-hidden />
                    Gérer la boutique
                  </Link>
                )}
                <Link href="/promouvoir" className={buttonClass("soft")}>
                  <Megaphone className="size-5" aria-hidden />
                  Promouvoir
                </Link>
                <Link href={`/statistiques?page=${page.id}`} className={buttonClass("soft")}>
                  <ChartNoAxesColumn className="size-5" aria-hidden />
                  Statistiques
                </Link>
                <Link href={`/reels/nouveau?page=${page.id}`} className={buttonClass("soft")}>
                  <Clapperboard className="size-5" aria-hidden />
                  Créer un réel
                </Link>
              </>
            )
          ) : (
            <>
              <FollowPageButton id={page.id} following={following} />
              <Link href={`/messages/${page.owner.username}`} className={buttonClass("soft")}>
                <MessageCircle className="size-5" aria-hidden />
                Message
              </Link>
            </>
          )
        }
      >
        {summary && (
          <Link href={`/marche/vendeur/${page.owner.username}`} className="mt-3 block rounded-xl border border-line p-3 hover:border-accent">
            <span className="font-semibold">Avis des clients</span>
            <SellerScore summary={summary} />
          </Link>
        )}
        <ProfileTabs base={`/pages/${page.id}`} active={inShop ? "boutique" : view} shop={page.is_shop} />
        <Glance>
          <AboutLines about={page} editHref={mine && !page.removed_at ? `/pages/${page.id}/modifier` : null} />
          {page.is_shop &&
            (
              [
                [MapPin, [page.address, page.city].filter(Boolean).join(", ")],
                [Clock, page.hours],
                [Truck, page.delivery],
              ] as const
            ).map(
              ([Icon, text]) =>
                text && (
                  <li key={text}>
                    <Icon aria-hidden />
                    <span dir="auto" className="min-w-0 whitespace-pre-wrap break-words py-2">
                      {text}
                    </span>
                  </li>
                ),
            )}
          <li>
            <Globe aria-hidden />
            Page visible par tous les membres
          </li>
          <li>
            <UserRound aria-hidden />
            <Link href={`/u/${page.owner.username}`} className="min-w-0 truncate font-semibold">
              Gérée par @{page.owner.username}
            </Link>
          </li>
          <li>
            <CalendarDays aria-hidden />
            Créée le {new Date(page.created_at).toLocaleDateString("fr", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" })}
          </li>
        </Glance>
        {!mine && (
          <div className="mt-3 flex flex-wrap border-t border-line pt-3">
            <ItemMenu target="page_id" id={page.id} canReport />
          </div>
        )}
      </ProfileHeader>
      {products ? (
        <>
          {products.items.length > 0 ? (
            <ListingGrid items={products.items} />
          ) : (
            <div className="sheet">
              <EmptyState title={open ? "Aucun produit pour le moment" : "Boutique fermée pour le moment"} />
            </div>
          )}
          {products.next && (
            <p className="text-center">
              <Link href={`/pages/${page.id}?${new URLSearchParams({ vue: "boutique", avant: products.next.at, suite: products.next.id })}`} className={buttonClass("line")}>
                Produits suivants
              </Link>
            </p>
          )}
        </>
      ) : view ? (
        <MediaGrid key={view} first={first} source={source} empty={<EmptyState title={view === "photos" ? "Aucune photo" : "Aucun réel"} />} />
      ) : (
      <PostList
        key={first.items[0]?.id ?? "vide"}
        first={first}
        source={source}
        me={me.id}
        empty={<EmptyState title="Aucune publication pour le moment">{mine && !page.removed_at && "Touchez « Publier » pour écrire la première."}</EmptyState>}
      />
      )}
    </div>
  );
}
