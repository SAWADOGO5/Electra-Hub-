"use client";

import { ImagePlus } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { editPost } from "@/actions/posts";
import { Button } from "@/components/ui/button";
import { buttonClass } from "@/components/ui/button-class";
import { Notice } from "@/components/ui/field";
import { showToast } from "@/components/ui/toast";
import { postImageUrl } from "@/lib/media";
import { signature } from "@/lib/pages";
import type { Post } from "@/lib/types";
import { uploadImage } from "@/lib/upload";
import { usePictures } from "@/lib/use-pictures";
import { LIMITS } from "@/lib/validation";
import { AudienceFields } from "./audience-fields";
import { PhotoField } from "./photo-field";
import { Photos } from "./photos";
import { SharedNews, SharedOriginal } from "./shared";

export function EditForm({ post }: { post: Post }) {
  const router = useRouter();
  const [body, setBody] = useState(post.body);
  const [visibility, setVisibility] = useState(post.visibility);
  const [comments, setComments] = useState(post.comments_from);
  const [step, setStep] = useState("");
  const [error, setError] = useState("");
  const input = useRef<HTMLInputElement>(null);
  const [kept, setKept] = useState(post.media);
  const { pictures, setPictures, pick } = usePictures(LIMITS.images, setError, kept.length);
  // Déjà envoyées : un nouvel essai ne renvoie pas tout.
  const sent = useRef(new Map<File, Awaited<ReturnType<typeof uploadImage>>>());
  // Un partage montre déjà un contenu, et la vidéo d'un réel ne change pas : pas de photos à choisir.
  const video = Boolean(post.media[0]?.video_path);
  const shares = post.is_share || Boolean(post.link_url) || video;
  const count = kept.length + pictures.length;

  async function save() {
    setError("");
    try {
      const media = kept.map(({ path, width, height, alt }) => ({ path, width, height, alt }));
      for (const [i, { file, alt }] of pictures.entries()) {
        setStep(`Envoi de la photo ${i + 1} sur ${pictures.length}…`);
        if (!sent.current.has(file)) sent.current.set(file, await uploadImage("post-media", post.author.id, file, 1600));
        media.push({ ...sent.current.get(file)!, alt });
      }
      setStep("Enregistrement…");
      const result = await editPost({ id: post.id, body, visibility, comments, media: shares ? null : media });
      if (result.ok) {
        showToast({ text: "Modifications enregistrées." });
        router.replace(`/publication/${post.id}`);
        return;
      }
      setError(result.message ?? "");
    } catch (cause) {
      console.error("Envoi impossible", cause);
      setError("L'envoi a échoué. Vos changements sont encore à l'écran : vérifiez votre connexion, ou essayez une autre photo.");
    }
    setStep("");
  }

  return (
    <form
      className="sheet space-y-4 p-4 sm:p-5"
      onSubmit={(e) => {
        e.preventDefault();
        void save();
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
        className="min-h-36 w-full resize-none bg-transparent text-lg leading-relaxed outline-none field-sizing-content"
      />
      {post.link_url ? (
        <SharedNews url={post.link_url} title={post.link_title!} source={post.link_source!} />
      ) : (
        post.is_share && <SharedOriginal post={post.original} />
      )}
      {video && <Photos media={post.media} author={signature(post).person.display_name} />}
      {!video && count > 0 && (
        <ul className="grid gap-3 sm:grid-cols-2">
          {kept.map((photo, i) => (
            <PhotoField
              key={photo.path}
              number={i + 1}
              src={postImageUrl(photo.path)}
              alt={photo.alt}
              onAlt={(alt) => setKept(kept.map((p) => (p === photo ? { ...p, alt } : p)))}
              onRemove={() => setKept(kept.filter((p) => p !== photo))}
            />
          ))}
          {pictures.map((picture, i) => (
            <PhotoField
              key={picture.preview}
              number={kept.length + i + 1}
              src={picture.preview}
              alt={picture.alt}
              onAlt={(alt) => setPictures(pictures.map((p) => (p === picture ? { ...p, alt } : p)))}
              onRemove={() => setPictures(pictures.filter((p) => p !== picture))}
            />
          ))}
        </ul>
      )}
      {!shares && (
        <>
          <input ref={input} type="file" accept="image/*" multiple hidden aria-label="Ajouter des photos" onChange={(e) => pick(e.target)} />
          <Button variant="line" disabled={count >= LIMITS.images} onClick={() => input.current?.click()}>
            <ImagePlus className="size-5" aria-hidden />
            Photo
          </Button>
        </>
      )}
      <AudienceFields page={Boolean(post.page)} visibility={visibility} onVisibility={setVisibility} comments={comments} onComments={setComments} />
      <p className="text-sm text-muted">
        {video
          ? "Si vous changez le texte, la mention « Modifiée » s'affiche sous la date. La vidéo ne peut pas être remplacée."
          : "Si vous changez le texte ou les photos, la mention « Modifiée » s'affiche sous la date. Une photo retirée est effacée."}
      </p>
      {error && <Notice>{error}</Notice>}
      <div className="flex flex-wrap gap-2">
        <Button type="submit" pending={Boolean(step)} disabled={!shares && !count && !body.trim()}>
          Enregistrer
        </Button>
        <Link href={`/publication/${post.id}`} className={buttonClass("quiet")}>
          Annuler
        </Link>
      </div>
      {step && (
        <p role="status" className="text-sm text-muted">
          {step}
        </p>
      )}
    </form>
  );
}
