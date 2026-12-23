"use client";

import { ImagePlus, X } from "lucide-react";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { createPost } from "@/actions/posts";
import { Button } from "@/components/ui/button";
import { Notice } from "@/components/ui/field";
import { showToast } from "@/components/ui/toast";
import { playSound } from "@/lib/sounds";
import type { CommentsFrom, SharedPost, Visibility } from "@/lib/types";
import { uploadImage } from "@/lib/upload";
import { usePictures } from "@/lib/use-pictures";
import { LIMITS } from "@/lib/validation";
import { AudienceFields } from "./audience-fields";
import { SharedNews, SharedOriginal } from "./shared";

const PUBLISHED: Record<Visibility, string> = {
  public: "Votre publication est en ligne.",
  followers: "Publié pour vos abonnés.",
  private: "Publié. Vous seul pouvez le voir.",
};

type Props = {
  me: string;
  /** Choix par défaut, réglés dans Paramètres. */
  defaults: { visibility: Visibility; comments: CommentsFrom };
  shared?: { post: SharedPost } | { article: { url: string; title: string; source: string } } | null;
};

export function Composer({ me, defaults, shared = null }: Props) {
  const router = useRouter();
  const [body, setBody] = useState("");
  const [visibility, setVisibility] = useState(defaults.visibility);
  const [comments, setComments] = useState(defaults.comments);
  const [step, setStep] = useState("");
  const [error, setError] = useState("");
  const input = useRef<HTMLInputElement>(null);
  const { pictures, setPictures, pick } = usePictures(LIMITS.images, setError);

  async function publish() {
    setError("");
    try {
      const media = [];
      for (const [i, picture] of pictures.entries()) {
        setStep(`Envoi de la photo ${i + 1} sur ${pictures.length}…`);
        media.push({ ...(await uploadImage("post-media", me, picture.file, 1600)), alt: picture.alt });
      }
      setStep("Publication…");
      const result = await createPost({
        body,
        visibility,
        comments,
        media,
        shared: shared && "post" in shared ? shared.post.id : null,
        link: shared && "article" in shared ? shared.article.url : null,
      });
      if (result.ok) {
        // Le serveur a confirmé : la publication existe vraiment.
        showToast({ text: PUBLISHED[visibility], link: { href: `/publication/${result.id}`, label: "Voir" } });
        void playSound("publication");
        router.push(visibility === "public" ? "/fil" : "/fil?vue=abonnements");
        return;
      }
      setError(result.message ?? "");
    } catch (cause) {
      console.error("Envoi impossible", cause);
      setError("L'envoi a échoué. Votre texte est conservé : vérifiez votre connexion, ou essayez une autre photo.");
    }
    setStep("");
  }

  const empty = !shared && !body.trim() && !pictures.length;
  return (
    <form
      className="sheet space-y-4 p-4 sm:p-5"
      onSubmit={(e) => {
        e.preventDefault();
        void publish();
      }}
    >
      <label htmlFor="body" className="sr-only">
        Votre publication
      </label>
      <textarea
        id="body"
        dir="auto"
        rows={shared ? 2 : 5}
        maxLength={LIMITS.post}
        value={body}
        onChange={(e) => setBody(e.target.value)}
        placeholder={shared ? "Donnez votre avis (facultatif)" : "Qu'avez-vous envie de partager ?"}
        className={`${shared ? "min-h-20" : "min-h-36"} w-full resize-none bg-transparent text-lg leading-relaxed outline-none field-sizing-content placeholder:text-muted`}
      />
      {body.length > LIMITS.post - 300 && <p className="text-right text-sm text-muted">{LIMITS.post - body.length} restants</p>}

      {shared && ("post" in shared ? <SharedOriginal post={shared.post} /> : <SharedNews {...shared.article} />)}

      {pictures.length > 0 && (
        <ul className="grid gap-3 sm:grid-cols-2">
          {pictures.map((picture, i) => (
            <li key={picture.preview} className="space-y-2">
              <div className="relative">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={picture.preview} alt="" className="aspect-video w-full rounded-xl bg-raised object-cover" />
                <button
                  type="button"
                  aria-label={`Retirer la photo ${i + 1}`}
                  onClick={() => setPictures(pictures.filter((p) => p !== picture))}
                  className="absolute right-2 top-2 grid size-11 place-items-center rounded-full bg-night/80 text-ivory"
                >
                  <X className="size-5" aria-hidden />
                </button>
              </div>
              <input
                aria-label={`Description de la photo ${i + 1}`}
                placeholder="Décrire la photo (pour les personnes aveugles)"
                maxLength={300}
                value={picture.alt}
                onChange={(e) => setPictures(pictures.map((p) => (p === picture ? { ...p, alt: e.target.value } : p)))}
                className="field text-sm"
              />
            </li>
          ))}
        </ul>
      )}

      {error && <Notice>{error}</Notice>}
      {/* Un partage montre déjà un contenu : on n'y ajoute pas de photos. */}
      {!shared && (
        <>
          <input ref={input} type="file" accept="image/*" multiple hidden aria-label="Ajouter des photos" onChange={(e) => pick(e.target)} />
          <Button variant="line" disabled={pictures.length >= LIMITS.images} onClick={() => input.current?.click()}>
            <ImagePlus className="size-5" aria-hidden />
            Photo
          </Button>
        </>
      )}
      <AudienceFields visibility={visibility} onVisibility={setVisibility} comments={comments} onComments={setComments} />
      <Button type="submit" pending={Boolean(step)} disabled={empty} className="w-full">
        Publier
      </Button>
      {step && (
        <p role="status" className="text-sm text-muted">
          {step}
        </p>
      )}
    </form>
  );
}
