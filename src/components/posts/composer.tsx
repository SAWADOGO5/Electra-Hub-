"use client";

import { ImagePlus, X } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { createPost } from "@/actions/posts";
import { Button } from "@/components/ui/button";
import { Notice } from "@/components/ui/field";
import { showToast } from "@/components/ui/toast";
import { playSound } from "@/lib/sounds";
import type { Visibility } from "@/lib/types";
import { uploadImage } from "@/lib/upload";
import { LIMITS } from "@/lib/validation";

const PUBLISHED: Record<Visibility, string> = {
  public: "Votre publication est en ligne.",
  followers: "Publié pour vos abonnés.",
  private: "Publié. Vous seul pouvez le voir.",
};

type Picture = { file: File; preview: string; alt: string };

export function Composer({ me }: { me: string }) {
  const router = useRouter();
  const [body, setBody] = useState("");
  const [visibility, setVisibility] = useState<Visibility>("public");
  const [pictures, setPictures] = useState<Picture[]>([]);
  const [step, setStep] = useState("");
  const [error, setError] = useState("");
  const input = useRef<HTMLInputElement>(null);

  // Libère la mémoire des aperçus en quittant la page.
  const previews = useRef<string[]>([]);
  useEffect(() => () => previews.current.forEach((url) => URL.revokeObjectURL(url)), []);

  function pick(files: FileList | null) {
    const images = [...(files ?? [])].filter((f) => f.type.startsWith("image/"));
    const room = LIMITS.images - pictures.length;
    setError(images.length > room ? `${LIMITS.images} photos maximum : les suivantes n'ont pas été ajoutées.` : "");
    const added = images.slice(0, room).map((file) => ({ file, preview: URL.createObjectURL(file), alt: "" }));
    previews.current.push(...added.map((p) => p.preview));
    setPictures([...pictures, ...added]);
    if (input.current) input.current.value = "";
  }

  async function publish() {
    setError("");
    try {
      const media = [];
      for (const [i, picture] of pictures.entries()) {
        setStep(`Envoi de la photo ${i + 1} sur ${pictures.length}…`);
        media.push({ ...(await uploadImage("post-media", me, picture.file, 1600)), alt: picture.alt });
      }
      setStep("Publication…");
      const result = await createPost({ body, visibility, media });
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

  const empty = !body.trim() && !pictures.length;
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
        rows={5}
        maxLength={LIMITS.post}
        value={body}
        onChange={(e) => setBody(e.target.value)}
        placeholder="Qu'avez-vous envie de partager ?"
        className="min-h-36 w-full resize-none bg-transparent text-lg leading-relaxed outline-none field-sizing-content placeholder:text-muted"
      />
      {body.length > LIMITS.post - 300 && <p className="text-right text-sm text-muted">{LIMITS.post - body.length} restants</p>}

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
      <div className="flex flex-wrap items-center gap-3 border-t border-line pt-4">
        <input ref={input} type="file" accept="image/*" multiple hidden aria-label="Ajouter des photos" onChange={(e) => pick(e.target.files)} />
        <Button variant="line" disabled={pictures.length >= LIMITS.images} onClick={() => input.current?.click()}>
          <ImagePlus className="size-5" aria-hidden />
          Photo
        </Button>
        <label className="sr-only" htmlFor="visibility">
          Qui peut voir ?
        </label>
        <select
          id="visibility"
          value={visibility}
          onChange={(e) => setVisibility(e.target.value as Visibility)}
          className="min-h-11 rounded-full border border-line bg-surface px-4 text-[0.95rem]"
        >
          <option value="public">Tout le monde</option>
          <option value="followers">Mes abonnés</option>
          <option value="private">Moi uniquement</option>
        </select>
        <Button type="submit" pending={Boolean(step)} disabled={empty} className="ml-auto">
          Publier
        </Button>
      </div>
      {step && (
        <p role="status" className="text-sm text-muted">
          {step}
        </p>
      )}
    </form>
  );
}
