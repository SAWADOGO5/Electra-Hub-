"use client";

import Link from "next/link";
import { useActionState, useState } from "react";
import { addComment, deleteComment } from "@/actions/posts";
import { Avatar, PersonName } from "@/components/profile/avatar";
import { SubmitButton } from "@/components/ui/button";
import { Notice } from "@/components/ui/field";
import { timeAgo } from "@/lib/locale";
import { playSound } from "@/lib/sounds";
import type { ActionState, Comment, CommentsFrom } from "@/lib/types";
import { LIMITS } from "@/lib/validation";
import { ItemMenu } from "./post-menu";

type Props = { postId: string; postAuthorId: string; me: string; comments: Comment[]; canComment: boolean; from: CommentsFrom };

function CommentForm({ postId, parentId, onDone }: { postId: string; parentId?: string; onDone?: () => void }) {
  const [text, setText] = useState("");
  const [state, action] = useActionState(async (previous: ActionState, form: FormData) => {
    const result = await addComment(previous, form).catch(() => ({ ok: false, message: "Connexion interrompue. Réessayez." }));
    if (result.ok) {
      void playSound("comment");
      setText("");
      onDone?.();
    }
    return result;
  }, { ok: false });
  const id = `comment-${parentId ?? "new"}`;
  return (
    <form action={action} className="space-y-3">
      <input type="hidden" name="post_id" value={postId} />
      <input type="hidden" name="parent_id" value={parentId ?? ""} />
      <div className="flex items-end gap-2">
        <label htmlFor={id} className="sr-only">
          {parentId ? "Votre réponse" : "Votre commentaire"}
        </label>
        <textarea
          id={id}
          name="body"
          dir="auto"
          rows={1}
          required
          autoFocus={Boolean(parentId)}
          maxLength={LIMITS.comment}
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder={parentId ? "Votre réponse" : "Votre commentaire"}
          className="field max-h-48 resize-none field-sizing-content"
        />
        <SubmitButton disabled={!text.trim()}>Envoyer</SubmitButton>
      </div>
      {!state.ok && state.message && <Notice>{state.message}</Notice>}
    </form>
  );
}

function CommentItem({ comment, me, postId, postAuthorId }: { comment: Comment } & Pick<Props, "me" | "postId" | "postAuthorId">) {
  return (
    <div className="flex gap-3">
      <Link href={`/u/${comment.author.username}`} tabIndex={-1} aria-hidden>
        <Avatar person={comment.author} size="sm" />
      </Link>
      <div className="flex min-w-0 flex-1 flex-wrap items-start">
        <div className="min-w-0 flex-1">
          <Link href={`/u/${comment.author.username}`} className="inline-flex max-w-full items-center gap-2">
            <PersonName person={comment.author} />
            <time dateTime={comment.created_at} suppressHydrationWarning className="shrink-0 text-sm text-muted">
              {timeAgo(comment.created_at)}
            </time>
          </Link>
          <p dir="auto" className="whitespace-pre-wrap break-words leading-relaxed">
            {comment.body}
          </p>
          {comment.removed_at && <p className="text-sm text-danger">Retiré par la modération. Vous seul le voyez.</p>}
        </div>
        <ItemMenu
          target="comment_id"
          id={comment.id}
          canReport={comment.author.id !== me}
          onDelete={[comment.author.id, postAuthorId].includes(me) ? () => deleteComment(comment.id, postId) : undefined}
        />
      </div>
    </div>
  );
}

export function Comments({ comments, canComment, from, ...context }: Props) {
  const [replyTo, setReplyTo] = useState<string | null>(null);
  const roots = comments.filter((c) => !c.parent_id);
  return (
    <section aria-labelledby="comments-title" className="sheet space-y-6 p-4 sm:p-5">
      <h2 id="comments-title" className="font-display text-xl">
        Commentaires
      </h2>
      {canComment ? (
        <CommentForm postId={context.postId} />
      ) : (
        <p className="rounded-xl border border-line px-4 py-3 text-muted">
          {from === "followers" ? "Seuls les abonnés de l'auteur peuvent commenter." : "L'auteur a fermé les commentaires."}
        </p>
      )}
      {canComment && roots.length === 0 && <p className="text-muted">Pas encore de commentaire. Lancez la conversation.</p>}
      <ul className="space-y-6">
        {roots.map((root) => (
          <li key={root.id} className="space-y-3">
            <CommentItem comment={root} {...context} />
            <div className="ml-4 space-y-4 border-l border-line pl-4 sm:ml-12">
              {comments
                .filter((c) => c.parent_id === root.id)
                .map((reply) => (
                  <CommentItem key={reply.id} comment={reply} {...context} />
                ))}
              {replyTo === root.id ? (
                <CommentForm postId={context.postId} parentId={root.id} onDone={() => setReplyTo(null)} />
              ) : (
                canComment && (
                  <button type="button" onClick={() => setReplyTo(root.id)} className="min-h-11 text-sm font-semibold text-accent">
                    Répondre
                  </button>
                )
              )}
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}
