"use client";

import { ImagePlus } from "lucide-react";
import { useRef, useState } from "react";
import { createStory } from "@/actions/stories";
import { Button } from "@/components/ui/button";
import { Notice } from "@/components/ui/field";
import type { Gem } from "@/components/ui/gems";
import { uploadImage } from "@/lib/upload";
import { usePictures } from "@/lib/use-pictures";
import { LIMITS } from "@/lib/validation";
import { STORY_COLORS } from "./colors";

export function StoryForm({ me, isPrivate }: { me: string; isPrivate: boolean }) {
  const [body, setBody] = useState("");
  const [color, setColor] = useState<Gem>("emerald");
  const [visibility, setVisibility] = useState<"public" | "followers">(isPrivate ? "followers" : "public");
  const [step, setStep] = useState("");
  const [error, setError] = useState("");
  const input = useRef<HTMLInputElement>(null);
  const sent = useRef(new Map<File, Awaited<ReturnType<typeof uploadImage>>>());
  const { pictures, setPictures, pick } = usePictures(1, setError);
  const photo = pictures[0];

  async function publish() {
    setError("");
    try {
      if (photo && !sent.current.has(photo.file)) {
        setStep("Envoi de la photo…");
        sent.current.set(photo.file, await uploadImage("post-media", me, photo.file, 1600));
      }
      setStep("Publication…");
      // Rien n'est renvoyé si la story est publiée : la page change.
      const result = await createStory({ body, visibility, color, media: photo ? sent.current.get(photo.file) : null });
      if (!result) return;
      setError(result.message ?? "");
    } catch (cause) {
      console.error("Envoi impossible", cause);
      setError("L'envoi a échoué. Vérifiez votre connexion, ou essayez une autre photo.");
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
      {photo ? (
        <div className="space-y-3">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={photo.preview} alt="Votre photo" className="max-h-[60dvh] w-full rounded-2xl bg-night object-contain" />
          <label htmlFor="story-text" className="block text-sm text-muted">
            Texte sur la photo (facultatif)
          </label>
          <textarea id="story-text" dir="auto" rows={2} maxLength={LIMITS.story} value={body} onChange={(e) => setBody(e.target.value)} className="field resize-none" />
          <Button variant="quiet" onClick={() => setPictures([])}>
            Retirer la photo
          </Button>
        </div>
      ) : (
        <>
          <div className="grid min-h-[45dvh] place-items-center rounded-2xl p-6" style={{ background: STORY_COLORS[color].background }}>
            <label htmlFor="story-text" className="sr-only">
              Votre story
            </label>
            <textarea
              id="story-text"
              dir="auto"
              rows={3}
              maxLength={LIMITS.story}
              value={body}
              onChange={(e) => setBody(e.target.value)}
              placeholder="Écrivez ici"
              className="w-full resize-none bg-transparent text-center font-display text-2xl leading-snug text-[#f5efe1] outline-none field-sizing-content placeholder:text-[#f5efe1]/70"
            />
          </div>
          <fieldset className="flex flex-wrap gap-2">
            <legend className="mb-2 text-sm text-muted">Couleur du fond</legend>
            {(Object.keys(STORY_COLORS) as Gem[]).map((gem) => (
              <button
                key={gem}
                type="button"
                aria-label={STORY_COLORS[gem].label}
                aria-pressed={color === gem}
                onClick={() => setColor(gem)}
                style={{ background: STORY_COLORS[gem].background }}
                className={`size-11 rounded-full border-2 ${color === gem ? "border-accent" : "border-line"}`}
              />
            ))}
          </fieldset>
          <input ref={input} type="file" accept="image/*" hidden aria-label="Choisir une photo" onChange={(e) => pick(e.target)} />
          <Button variant="line" onClick={() => input.current?.click()}>
            <ImagePlus className="size-5" aria-hidden />
            Choisir une photo
          </Button>
        </>
      )}
      <div className="space-y-1.5">
        <label htmlFor="story-who" className="block text-sm text-muted">
          Qui peut voir ?
        </label>
        <select id="story-who" className="field" value={visibility} onChange={(e) => setVisibility(e.target.value as typeof visibility)}>
          {!isPrivate && <option value="public">Tout le monde</option>}
          <option value="followers">Mes abonnés</option>
        </select>
      </div>
      <p className="text-sm text-muted">Votre story disparaît après 24 heures. Vous verrez qui l&apos;a regardée.</p>
      {error && <Notice>{error}</Notice>}
      <Button type="submit" pending={Boolean(step)} disabled={!photo && !body.trim()} className="w-full">
        Publier la story
      </Button>
      {step && (
        <p role="status" className="text-sm text-muted">
          {step}
        </p>
      )}
    </form>
  );
}
