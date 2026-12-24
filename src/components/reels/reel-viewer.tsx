"use client";

import { Clapperboard, Play, Volume2, VolumeX, X } from "lucide-react";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { loadMorePosts } from "@/actions/posts";
import { PostOptions } from "@/components/posts/post-options";
import { ReactionBar } from "@/components/posts/reaction-bar";
import { useSaved } from "@/components/posts/use-saved";
import { Avatar, PersonName } from "@/components/profile/avatar";
import { useDataSaver } from "@/components/settings-context";
import { postImageUrl, videoUrl } from "@/lib/media";
import { signature } from "@/lib/pages";
import { markPostSeen } from "@/lib/post-views";
import type { Page } from "@/lib/queries";
import type { Post } from "@/lib/types";

const round = "grid size-11 place-items-center rounded-full bg-[#090807]/60 text-[#f5efe1]";

/** Un réel par écran. Seule la vidéo affichée se charge : les suivantes attendent leur tour. */
export function ReelViewer({ first, me }: { first: Page<Post>; me: string }) {
  const [posts, setPosts] = useState(first.items);
  const [next, setNext] = useState(first.next);
  const [active, setActive] = useState(first.items[0]?.id ?? "");
  const [muted, setMuted] = useState(false);
  const loading = useRef(false);
  const place = posts.findIndex((p) => p.id === active);

  useEffect(() => {
    if (!next || loading.current || place < posts.length - 2) return;
    loading.current = true;
    loadMorePosts({ kind: "reels" }, next)
      .then((page) => {
        setPosts((old) => [...old, ...page.items.filter((p) => !old.some((o) => o.id === p.id))]);
        setNext(page.next);
      })
      .catch(() => {})
      .finally(() => (loading.current = false));
  }, [next, place, posts.length]);

  return (
    <section aria-label="Réels" className="sombre fixed inset-0 z-50 bg-[#090807] text-[#f5efe1]">
      <div className="pointer-events-none absolute inset-x-0 top-0 z-10 mx-auto flex max-w-xl items-center gap-2 p-3">
        <h1 className="flex-1 font-display text-xl drop-shadow">Réels</h1>
        <Link href="/reels/nouveau" aria-label="Créer un réel" className={`${round} pointer-events-auto`}>
          <Clapperboard className="size-5" aria-hidden />
        </Link>
        <button type="button" aria-label={muted ? "Remettre le son" : "Couper le son"} onClick={() => setMuted(!muted)} className={`${round} pointer-events-auto`}>
          {muted ? <VolumeX className="size-5" aria-hidden /> : <Volume2 className="size-5" aria-hidden />}
        </button>
        <Link href="/fil" aria-label="Fermer" className={`${round} pointer-events-auto`}>
          <X className="size-6" aria-hidden />
        </Link>
      </div>
      <div className="h-dvh snap-y snap-mandatory overflow-y-auto overscroll-contain">
        {posts.map((post) => (
          <Reel key={post.id} post={post} me={me} active={post.id === active} muted={muted} onMuted={() => setMuted(true)} onActive={() => setActive(post.id)} onDeleted={() => setPosts((old) => old.filter((p) => p.id !== post.id))} />
        ))}
        {!posts.length && (
          <p className="grid h-full place-items-center p-8 text-center">
            <Link href="/fil" className="underline">
              Plus aucun réel ici. Retour à l&apos;accueil
            </Link>
          </p>
        )}
      </div>
    </section>
  );
}

type Props = { post: Post; me: string; active: boolean; muted: boolean; onMuted: () => void; onActive: () => void; onDeleted: () => void };

function Reel({ post, me, active, muted, onMuted, onActive, onDeleted }: Props) {
  const saver = useDataSaver();
  const box = useRef<HTMLElement>(null);
  const player = useRef<HTMLVideoElement>(null);
  const [asked, setAsked] = useState(false);
  const [paused, setPaused] = useState(false);
  const [failed, setFailed] = useState(false);
  const [open, setOpen] = useState(false);
  const { saved, toggleSaved, error } = useSaved(post);
  const media = post.media[0]!;
  const by = signature(post);
  // Avec l'économiseur de données, chaque vidéo attend un appui.
  const load = active && (!saver || asked);

  const announce = useRef(onActive);
  const silence = useRef(onMuted);
  useEffect(() => {
    announce.current = onActive;
    silence.current = onMuted;
  });
  useEffect(() => {
    const observer = new IntersectionObserver(([entry]) => entry?.isIntersecting && announce.current(), { threshold: 0.6 });
    observer.observe(box.current!);
    return () => observer.disconnect();
  }, []);
  useEffect(() => {
    const element = player.current;
    if (!load || !element) return;
    element.play().catch((cause) => {
      if (!(cause instanceof DOMException) || cause.name !== "NotAllowedError") return;
      // Le navigateur refuse le son sans appui : on démarre muet, le bouton permet de le remettre.
      silence.current();
      element.muted = true;
      element.play().catch(() => setPaused(true));
    });
    return () => element.pause();
  }, [load]);

  useEffect(() => {
    if (!active || post.author.id === me) return;
    const wait = setTimeout(() => markPostSeen(post.id), 1000);
    return () => clearTimeout(wait);
  }, [active, me, post.author.id, post.id]);

  function toggle() {
    if (!load) return setAsked(true);
    const element = player.current!;
    if (element.paused) void element.play().catch(() => setFailed(true));
    else element.pause();
  }

  return (
    <article ref={box} aria-label={`Réel de ${by.person.display_name}`} className="mx-auto flex h-dvh max-w-xl snap-start snap-always flex-col pb-[env(safe-area-inset-bottom)]">
      <button type="button" onClick={toggle} aria-label={load && !paused ? "Mettre en pause" : "Lire la vidéo"} className="relative min-h-0 flex-1">
        {load ? (
          <video
            ref={player}
            src={videoUrl(media.video_path!)}
            poster={postImageUrl(media.path)}
            loop
            playsInline
            muted={muted}
            onPlay={() => setPaused(false)}
            onPause={() => setPaused(true)}
            onError={() => setFailed(true)}
            className="absolute inset-0 size-full object-contain"
          />
        ) : (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={postImageUrl(media.path)} alt="" loading="lazy" className="absolute inset-0 size-full object-contain" />
        )}
        {(!load || paused) && (
          <span className="absolute inset-0 grid place-items-center">
            <span className="grid size-16 place-items-center rounded-full bg-gold text-night">
              <Play className="size-7 translate-x-0.5" aria-hidden />
            </span>
          </span>
        )}
      </button>
      {failed && (
        <p role="alert" className="px-4 pt-2 text-sm text-danger">
          Lecture impossible. Vérifiez votre connexion ou mettez à jour votre navigateur.
        </p>
      )}
      <div className="max-h-[65%] shrink-0 overflow-y-auto">
        <header className="flex flex-wrap items-center gap-x-3 gap-y-2 px-4 pt-3">
          <Link href={by.href} className="flex min-w-0 flex-1 items-center gap-3">
            <Avatar person={by.person} />
            <PersonName person={by.person} />
          </Link>
          <PostOptions post={post} mine={post.author.id === me} saved={saved} onSave={toggleSaved} onDeleted={onDeleted} />
        </header>
        {post.body && (
          <button type="button" dir="auto" aria-expanded={open} onClick={() => setOpen(!open)} className={`w-full whitespace-pre-wrap break-words px-4 pt-2 text-left leading-snug ${open ? "" : "line-clamp-2"}`}>
            {post.body}
          </button>
        )}
        {error && (
          <p role="alert" className="px-4 pt-2 text-sm text-danger">
            {error}
          </p>
        )}
        <ReactionBar post={post} me={me} saved={saved} onSave={toggleSaved} />
      </div>
    </article>
  );
}
