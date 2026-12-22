import Link from "next/link";
import { PostList } from "@/components/posts/post-list";
import { buttonClass } from "@/components/ui/button-class";
import { EmptyState } from "@/components/ui/states";
import { getPosts } from "@/lib/queries";
import { requireMember } from "@/lib/session";

export const metadata = { title: "Fil" };

export default async function FeedPage({ searchParams }: { searchParams: Promise<{ vue?: string }> }) {
  const me = await requireMember();
  const following = (await searchParams).vue === "abonnements";
  const source = { kind: following ? "following" : "discover" } as const;
  const first = await getPosts(source);
  const tabs = [
    { href: "/fil", label: "Découvrir", active: !following },
    { href: "/fil?vue=abonnements", label: "Abonnements", active: following },
  ];
  return (
    <div className="space-y-4">
      <h1 className="sr-only">Fil d&apos;actualité</h1>
      <nav aria-label="Choix du fil" className="flex gap-6 px-1">
        {tabs.map((tab) => (
          <Link
            key={tab.href}
            href={tab.href}
            aria-current={tab.active ? "page" : undefined}
            className={`border-b-2 py-2 font-display text-lg ${tab.active ? "border-gold text-ivory" : "border-transparent text-[#a89f8f]"}`}
          >
            {tab.label}
          </Link>
        ))}
      </nav>
      <PostList
        // Une nouvelle première publication remet la liste à zéro.
        key={`${source.kind}-${first.items[0]?.id ?? "vide"}`}
        first={first}
        source={source}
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
    </div>
  );
}
