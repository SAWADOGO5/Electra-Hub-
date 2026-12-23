"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { editPost } from "@/actions/posts";
import { Button } from "@/components/ui/button";
import { buttonClass } from "@/components/ui/button-class";
import { Notice } from "@/components/ui/field";
import { showToast } from "@/components/ui/toast";
import type { Post } from "@/lib/types";
import { LIMITS } from "@/lib/validation";
import { AudienceFields } from "./audience-fields";
import { Photos } from "./photos";
import { SharedNews, SharedOriginal } from "./shared";

export function EditForm({ post }: { post: Post }) {
  const router = useRouter();
  const [body, setBody] = useState(post.body);
  const [visibility, setVisibility] = useState(post.visibility);
  const [comments, setComments] = useState(post.comments_from);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const alone = !post.media.length && !post.is_share && !post.link_url;

  async function save() {
    setBusy(true);
    const result = await editPost({ id: post.id, body, visibility, comments }).catch(() => ({ ok: false, message: "Connexion interrompue. Votre texte est conservé : réessayez." }));
    if (!result.ok) {
      setBusy(false);
      return setError(result.message ?? "");
    }
    showToast({ text: "Modifications enregistrées." });
    router.replace(`/publication/${post.id}`);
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
      {post.media.length > 0 && (
        <div className="space-y-2">
          <Photos media={post.media} author={post.author.display_name} />
          <p className="text-sm text-muted">Les photos restent les mêmes. Pour les changer, faites une nouvelle publication.</p>
        </div>
      )}
      <AudienceFields visibility={visibility} onVisibility={setVisibility} comments={comments} onComments={setComments} />
      <p className="text-sm text-muted">Si vous changez le texte, la mention « Modifiée » s&apos;affiche sous la date.</p>
      {error && <Notice>{error}</Notice>}
      <div className="flex flex-wrap gap-2">
        <Button type="submit" pending={busy} disabled={alone && !body.trim()}>
          Enregistrer
        </Button>
        <Link href={`/publication/${post.id}`} className={buttonClass("quiet")}>
          Annuler
        </Link>
      </div>
    </form>
  );
}
