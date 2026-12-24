import { CalendarDays, ChartNoAxesColumn, Clapperboard, Globe, Megaphone, MessageCircle, SquarePen, UserRound } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { FollowPageButton } from "@/components/pages/page-forms";
import { MediaGrid } from "@/components/posts/media-grid";
import { PostList } from "@/components/posts/post-list";
import { ItemMenu } from "@/components/posts/post-menu";
import { AboutLines } from "@/components/profile/about-lines";
import { Glance, mediaView, ProfileHeader, ProfileTabs } from "@/components/profile/profile-header";
import { buttonClass } from "@/components/ui/button-class";
import { EmptyState } from "@/components/ui/states";
import { PAGE_CATEGORIES, pagePerson } from "@/lib/pages";
import { getPage, getPosts, isFollowingPage } from "@/lib/queries";
import { requireMember } from "@/lib/session";

type Props = { params: Promise<{ id: string }>; searchParams: Promise<{ vue?: unknown }> };
export const metadata = { title: "Page" };

export default async function MemberPagePage({ params, searchParams }: Props) {
  const view = mediaView((await searchParams).vue);
  const { id } = await params;
  const me = await requireMember();
  const page = await getPage(id);
  if (!page) notFound();
  const mine = page.owner.id === me.id;
  const source = { kind: "page", pageId: page.id, ...(view ? { only: view } : {}) } as const;
  const [first, following] = await Promise.all([getPosts(source), mine ? false : isFollowingPage(page.id, me.id)]);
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
        <ProfileTabs base={`/pages/${page.id}`} active={view} />
        <Glance>
          <AboutLines about={page} editHref={mine && !page.removed_at ? `/pages/${page.id}/modifier` : null} />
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
      {view ? (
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
