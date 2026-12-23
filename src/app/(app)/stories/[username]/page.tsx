import Link from "next/link";
import { StoryViewer } from "@/components/stories/story-viewer";
import { getStories, getStoryBar } from "@/lib/queries";
import { requireMember } from "@/lib/session";

export const metadata = { title: "Story" };

export default async function StoriesPage({ params }: { params: Promise<{ username: string }> }) {
  const me = await requireMember();
  const { username } = await params;
  const bar = await getStoryBar();
  const index = bar.findIndex((a) => a.username === username);
  const author = bar[index];
  const stories = author ? await getStories(author.id, me.id) : [];
  if (!author || !stories.length) {
    return (
      <div className="sheet space-y-4 p-6 text-center">
        <h1 className="font-display text-xl">Cette story n&apos;est plus visible</h1>
        <p className="text-muted">Une story disparaît après 24 heures. Son auteur a aussi pu la supprimer.</p>
        <Link href="/fil" className="inline-flex min-h-11 items-center text-accent underline">
          Retour à l&apos;accueil
        </Link>
      </div>
    );
  }
  // Après la dernière, on passe au membre suivant qui a du nouveau.
  const next = author.id === me.id ? null : (bar.slice(index + 1).find((a) => a.unseen)?.username ?? null);
  return <StoryViewer key={author.id} author={author} stories={stories} mine={author.id === me.id} next={next} />;
}
