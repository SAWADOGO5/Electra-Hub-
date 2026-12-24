import { ImagePlus } from "lucide-react";
import Link from "next/link";
import { Suspense } from "react";
import { News, NewsPreview } from "@/components/news/news";
import { PostList } from "@/components/posts/post-list";
import { ReelStrip } from "@/components/reels/reel-strip";
import { StoryBar } from "@/components/stories/story-bar";
import { Avatar } from "@/components/profile/avatar";
import { buttonClass } from "@/components/ui/button-class";
import { EmptyState } from "@/components/ui/states";
import { isTopic } from "@/lib/news";
import { getPosts, getSponsored, getStoryBar } from "@/lib/queries";
import { requireMember } from "@/lib/session";
import { getSettings } from "@/lib/settings";

export const metadata = { title: "Accueil" };

export default async function FeedPage({ searchParams }: { searchParams: Promise<{ vue?: string; sujet?: string | string[] }> }) {
  const me = await requireMember();
  const { vue, sujet } = await searchParams;
  const following = vue === "abonnements";
  const news = vue === "actualites";
  const source = { kind: following ? "following" : "discover" } as const;
  const [first, sponsored, stories, settings] = await Promise.all([news ? null : getPosts(source), news ? null : getSponsored(), getStoryBar(), getSettings(me.id)]);
  const tabs = [
    { href: "/fil", label: "Découvrir", active: !following && !news },
    { href: "/fil?vue=abonnements", label: "Abonnements", active: following },
    { href: "/fil?vue=actualites", label: "Actualités", active: news },
  ];
  return (
    <div className="space-y-2">
      <h1 className="sr-only">Fil d&apos;actualité</h1>
      <div className="sheet sheet-wide space-y-3 py-3 lg:px-2">
        <div className="flex items-center gap-3 px-3">
          <Link href={`/u/${me.username}`} aria-label="Voir mon profil" className="shrink-0 rounded-full">
            <Avatar person={me} />
          </Link>
          <Link href="/publier" className="flex min-h-11 min-w-0 flex-1 items-center rounded-full border border-line px-5 text-lg">
            Quoi de neuf ?
          </Link>
          <Link href="/publier" aria-label="Publier une photo" className="grid size-11 shrink-0 place-items-center rounded-full text-accent hover:bg-raised">
            <ImagePlus className="size-6" strokeWidth={1.6} aria-hidden />
          </Link>
        </div>
        <StoryBar me={me} authors={stories} saver={settings.data_saver} />
      </div>
      <nav aria-label="Choix du fil" className="sheet sheet-wide flex gap-6 overflow-x-auto px-4">
        {tabs.map((tab) => (
          <Link
            key={tab.href}
            href={tab.href}
            aria-current={tab.active ? "page" : undefined}
            className={`shrink-0 border-b-2 py-2 font-display text-base ${tab.active ? "border-gold text-ivory" : "border-transparent text-muted"}`}
          >
            {tab.label}
          </Link>
        ))}
      </nav>
      {!first ? (
        <News topic={isTopic(sujet) ? sujet : "football"} />
      ) : (
      <PostList
        // Une nouvelle première publication remet la liste à zéro.
        key={`${source.kind}-${first.items[0]?.id ?? "vide"}`}
        first={first}
        source={source}
        sponsored={sponsored}
        hideable
        between={
          following ? null : (
            <>
              <Suspense fallback={null}>
                <ReelStrip me={me.id} />
              </Suspense>
              <Suspense fallback={null}>
                <NewsPreview />
              </Suspense>
            </>
          )
        }
        me={me.id}
        empty={
          following ? (
            <EmptyState
              title="Votre fil vous attend"
              action={
                <Link href="/recherche" className={buttonClass()}>
                  Trouver des membres
                </Link>
              }
            >
              Abonnez-vous à des membres pour voir leurs publications ici.
            </EmptyState>
          ) : (
            <EmptyState
              title="Rien n'a encore été publié"
              action={
                <Link href="/publier" className={buttonClass()}>
                  Écrire la première publication
                </Link>
              }
            />
          )
        }
      />
      )}
    </div>
  );
}
