"use client";

import { Clapperboard } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { createReel } from "@/actions/posts";
import { clock } from "@/components/messages/voice-player";
import { AudienceFields } from "@/components/posts/audience-fields";
import { AuthorField } from "@/components/posts/author-field";
import { Button } from "@/components/ui/button";
import { Notice } from "@/components/ui/field";
import { showToast } from "@/components/ui/toast";
import { playSound } from "@/lib/sounds";
import type { CommentsFrom, PageRef, Visibility } from "@/lib/types";
import { uploadImage } from "@/lib/upload";
import { LIMITS } from "@/lib/validation";
import { prepareVideo, uploadVideo, VideoError, type ReelVideo } from "@/lib/video";

const megabytes = (bytes: number) => `${(bytes / 1_000_000).toLocaleString("fr-FR", { maximumFractionDigits: 1 })} Mo`;

type Props = { me: { id: string; display_name: string }; pages: PageRef[]; startPage?: string; defaults: { visibility: Visibility; comments: CommentsFrom } };

export function ReelForm({ me, pages, startPage = "", defaults }: Props) {
  const router = useRouter();
  const [video, setVideo] = useState<(ReelVideo & { url: string }) | null>(null);
  const [percent, setPercent] = useState<number | null>(null);
  const [body, setBody] = useState("");
  const [visibility, setVisibility] = useState(defaults.visibility);
  const [comments, setComments] = useState(defaults.comments);
  const [page, setPage] = useState(startPage);
  const [step, setStep] = useState("");
  const [error, setError] = useState("");
  const input = useRef<HTMLInputElement>(null);
  // Déjà envoyés : un nouvel essai ne consomme pas le forfait une seconde fois.
  const sent = useRef<{ image?: Awaited<ReturnType<typeof uploadImage>>; video?: string }>({});
  const preparing = percent !== null;

  useEffect(() => () => void (video && URL.revokeObjectURL(video.url)), [video]);
  // L'écran doit rester allumé : la préparation s'arrête s'il s'éteint.
  useEffect(() => {
    if (!preparing) return;
    const lock = navigator.wakeLock?.request("screen").catch(() => null);
    return () => void lock?.then((l) => l?.release());
  }, [preparing]);

  async function choose(file: File | undefined) {
    if (!file) return;
    setError("");
    setVideo(null);
    sent.current = {};
    setPercent(0);
    try {
      const ready = await prepareVideo(file, setPercent);
      setVideo({ ...ready, url: URL.createObjectURL(ready.blob) });
    } catch (cause) {
      console.error("Vidéo impossible à préparer", cause);
      setError(cause instanceof VideoError ? cause.message : "Cette vidéo n'a pas pu être préparée. Essayez-en une autre, ou mettez à jour votre navigateur.");
    }
    setPercent(null);
  }

  async function publish() {
    if (!video) return;
    setError("");
    try {
      setStep(`Envoi de la vidéo (${megabytes(video.blob.size)})… Gardez cette page ouverte.`);
      sent.current.image ??= await uploadImage("post-media", me.id, video.poster, 960);
      sent.current.video ??= await uploadVideo(me.id, video);
      setStep("Publication…");
      const result = await createReel({ page: page || null, body, visibility, comments, video: { ...sent.current.image, video: sent.current.video, seconds: video.seconds } });
      if (result.ok) {
        showToast({ text: "Votre réel est en ligne.", link: { href: `/publication/${result.id}`, label: "Voir" } });
        void playSound("publication");
        router.push(`/reels?debut=${result.id}`);
        return;
      }
      setError(result.message ?? "");
    } catch (cause) {
      console.error("Envoi impossible", cause);
      setError("L'envoi a échoué. Votre vidéo est conservée ici : vérifiez votre connexion et réessayez. Vous pouvez envoyer 10 vidéos par jour.");
    }
    setStep("");
  }

  return (
    <form
      className="sheet space-y-4 p-4 sm:p-5"
      onSubmit={(e) => {
        e.preventDefault();
        void publish();
      }}
    >
      <AuthorField name={me.display_name} pages={pages} page={page} onPage={setPage} disabled={Boolean(step)} />
      <input
        ref={input}
        type="file"
        accept="video/*"
        hidden
        aria-label="Choisir une vidéo"
        onChange={(e) => {
          void choose(e.target.files?.[0]);
          e.target.value = "";
        }}
      />
      {video && <video src={video.url} controls playsInline aria-label="Votre vidéo" className="max-h-[60dvh] w-full rounded-2xl bg-black" />}
      {preparing ? (
        <div className="space-y-2">
          <p role="status">Préparation de la vidéo : {percent} %</p>
          <progress max={100} value={percent} aria-label="Préparation" className="h-2 w-full accent-gold" />
          <p className="text-sm text-muted">La vidéo est allégée dans votre téléphone. Gardez cette page ouverte.</p>
        </div>
      ) : (
        <Button variant={video ? "line" : "gold"} className="w-full" disabled={Boolean(step)} onClick={() => input.current?.click()}>
          <Clapperboard className="size-5" aria-hidden />
          {video ? "Changer de vidéo" : "Choisir une vidéo"}
        </Button>
      )}
      {video && (
        <p className="text-sm text-muted">
          Durée {clock(video.seconds)}, {megabytes(video.blob.size)}.{video.cut && " Seule la première minute est gardée."}
          {video.silent && " Votre navigateur n'a pas pu garder le son de cette vidéo."}
        </p>
      )}
      <div className="space-y-1.5">
        <label htmlFor="reel-text" className="block text-sm text-muted">
          Description (facultatif)
        </label>
        <textarea id="reel-text" dir="auto" rows={3} maxLength={LIMITS.post} value={body} onChange={(e) => setBody(e.target.value)} className="field resize-none" />
      </div>
      <AudienceFields page={Boolean(page)} visibility={visibility} onVisibility={setVisibility} comments={comments} onComments={setComments} />
      <p className="text-sm text-muted">Une minute au maximum. Publiez vos propres vidéos : la musique et les films des autres sont protégés.</p>
      {error && <Notice>{error}</Notice>}
      <Button type="submit" pending={Boolean(step)} disabled={!video || preparing} className="w-full">
        Publier le réel
      </Button>
      {step && (
        <p role="status" className="text-sm text-muted">
          {step}
        </p>
      )}
    </form>
  );
}
