"use client";

import { ChevronLeft, ChevronRight, Eye, MessageCircle, Pause, Play, Trash2, X } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { deleteStory, loadStoryViewers, seeStory } from "@/actions/stories";
import { ItemMenu } from "@/components/posts/post-menu";
import { Avatar, PersonName } from "@/components/profile/avatar";
import { postImageUrl } from "@/lib/media";
import { timeAgo } from "@/lib/locale";
import type { Person, Story } from "@/lib/types";
import { STORY_COLORS, STORY_SECONDS } from "./colors";

type Props = { author: Person; stories: Story[]; mine: boolean; next: string | null };

const round = "grid size-11 shrink-0 place-items-center rounded-full text-[#f5efe1]";
const TICK = 100;

export function StoryViewer({ author, stories, mine, next }: Props) {
  const router = useRouter();
  const [at, setAt] = useState(() => Math.max(0, stories.findIndex((s) => !s.seen && !mine)));
  const [elapsed, setElapsed] = useState(0);
  const [paused, setPaused] = useState(false);
  // La photo doit être affichée avant que le temps ne compte : les connexions lentes ne perdent rien.
  const [ready, setReady] = useState("");
  const [viewers, setViewers] = useState<Person[] | null>(null);
  const [error, setError] = useState("");
  const story = stories[at]!;
  const running = !paused && viewers === null && (!story.media_path || ready === story.id);

  useEffect(() => {
    if (!mine) seeStory(story.id).catch(() => {});
  }, [mine, story.id]);

  useEffect(() => {
    if (!running) return;
    const timer = setInterval(() => document.visibilityState === "visible" && setElapsed((ms) => ms + TICK), TICK);
    return () => clearInterval(timer);
  }, [running, story.id]);

  function go(to: number) {
    setViewers(null);
    setError("");
    setElapsed(0);
    if (to < 0) return;
    if (to < stories.length) return setAt(to);
    router.replace(next ? `/stories/${next}` : "/fil");
  }
  const over = elapsed >= STORY_SECONDS * 1000;
  useEffect(() => {
    if (!over) return;
    const timer = setTimeout(() => go(at + 1));
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [over]);

  async function remove() {
    setPaused(true);
    if (!window.confirm("Supprimer cette story ?")) return setPaused(false);
    const result = await deleteStory(story.id).catch(() => ({ ok: false, message: "Connexion interrompue. Réessayez." }));
    if (!result.ok) return setError(result.message ?? "");
    router.replace("/fil");
  }
  async function showViewers() {
    setError("");
    if (viewers) return setViewers(null);
    try {
      setViewers(await loadStoryViewers(story.id));
    } catch {
      setError("Impossible d'afficher les vues. Vérifiez votre connexion.");
    }
  }

  return (
    <section aria-label={`Story de ${author.display_name}`} className="sombre fixed inset-0 z-50 flex flex-col bg-[#090807] pb-[env(safe-area-inset-bottom)] text-[#f5efe1]">
      <div className="mx-auto flex w-full max-w-xl flex-1 flex-col overflow-hidden">
        <div className="flex gap-1 px-3 pt-3" role="img" aria-label={`Story ${at + 1} sur ${stories.length}`}>
          {stories.map((s, i) => (
            <span key={s.id} className="h-1 flex-1 overflow-hidden rounded-full bg-[#f5efe1]/25">
              <span className="block h-full bg-[#dcc291]" style={{ width: i < at ? "100%" : i > at ? "0%" : `${Math.min(100, elapsed / (STORY_SECONDS * 10))}%` }} />
            </span>
          ))}
        </div>
        <header className="flex items-center gap-1 py-2 pl-3 pr-1">
          <Link href={`/u/${author.username}`} className="flex min-w-0 flex-1 items-center gap-3">
            <Avatar person={author} />
            <span className="min-w-0">
              <PersonName person={author} />
              <time dateTime={story.created_at} suppressHydrationWarning className="block text-sm text-[#cfc6b4]">
                {timeAgo(story.created_at)}
                {story.visibility === "followers" && " · Abonnés"}
              </time>
            </span>
          </Link>
          <button type="button" aria-label={paused ? "Reprendre" : "Mettre en pause"} onClick={() => setPaused(!paused)} className={round}>
            {paused ? <Play className="size-5" aria-hidden /> : <Pause className="size-5" aria-hidden />}
          </button>
          <button type="button" aria-label="Fermer" onClick={() => router.push("/fil")} className={round}>
            <X className="size-6" aria-hidden />
          </button>
        </header>
        {story.removed_at && <p className="mx-3 mb-2 rounded-xl border border-danger px-4 py-2 text-sm text-danger">Retirée par la modération. Vous seul la voyez.</p>}

        <div className="relative min-h-0 flex-1">
          {story.media_path ? (
            <>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img key={story.id} src={postImageUrl(story.media_path)} alt={story.body || `Photo de ${author.display_name}`} onLoad={() => setReady(story.id)} onError={() => setError("Cette photo ne s'affiche pas. Vérifiez votre connexion.")} className="absolute inset-0 size-full object-contain" />
              {story.body && (
                <p dir="auto" className="absolute inset-x-0 bottom-0 max-h-1/2 overflow-y-auto whitespace-pre-wrap break-words bg-gradient-to-t from-black/85 to-black/40 px-5 py-4 text-center text-lg leading-snug">
                  {story.body}
                </p>
              )}
            </>
          ) : (
            <div className="absolute inset-0 grid place-items-center overflow-y-auto p-8" style={{ background: STORY_COLORS[story.color ?? "gold"].background }}>
              <p dir="auto" className="max-w-full whitespace-pre-wrap break-words text-center font-display text-3xl leading-snug">
                {story.body}
              </p>
            </div>
          )}
          <button type="button" aria-label="Story précédente" disabled={at === 0} onClick={() => go(at - 1)} className="absolute inset-y-0 left-0 flex w-1/3 items-center pl-1 disabled:opacity-0">
            <ChevronLeft className="size-7 opacity-60" aria-hidden />
          </button>
          <button type="button" aria-label="Story suivante" onClick={() => go(at + 1)} className="absolute inset-y-0 right-0 flex w-2/3 items-center justify-end pr-1">
            <ChevronRight className="size-7 opacity-60" aria-hidden />
          </button>
        </div>

        {viewers && (
          <ul className="max-h-[40dvh] space-y-3 overflow-y-auto border-t border-[#2f2a23] p-4">
            {viewers.length === 0 && <li className="text-[#a89f8f]">Personne ne l&apos;a encore vue.</li>}
            {viewers.map((person) => (
              <li key={person.id}>
                <Link href={`/u/${person.username}`} className="flex items-center gap-3">
                  <Avatar person={person} size="sm" />
                  <PersonName person={person} />
                </Link>
              </li>
            ))}
          </ul>
        )}
        {error && (
          <p role="alert" className="px-4 pt-2 text-sm text-danger">
            {error}
          </p>
        )}
        <footer className="flex min-h-16 flex-wrap items-center gap-2 px-3 py-2">
          {mine ? (
            <>
              <button type="button" aria-expanded={viewers !== null} onClick={showViewers} className="flex min-h-11 flex-1 items-center gap-2 px-2">
                <Eye className="size-5" aria-hidden />
                Qui a vu ?
              </button>
              <button type="button" aria-label="Supprimer la story" onClick={remove} className={round}>
                <Trash2 className="size-5" aria-hidden />
              </button>
            </>
          ) : (
            <>
              <Link href={`/messages/${author.username}`} className="flex min-h-11 flex-1 items-center gap-2 px-2">
                <MessageCircle className="size-5" aria-hidden />
                Écrire à {author.display_name}
              </Link>
              <div className="contents" onClick={() => setPaused(true)}>
                <ItemMenu key={story.id} target="story_id" id={story.id} canReport />
              </div>
            </>
          )}
        </footer>
      </div>
    </section>
  );
}
