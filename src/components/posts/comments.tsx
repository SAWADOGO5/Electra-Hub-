"use client";

import { Mic, SendHorizontal, Trash2 } from "lucide-react";
import Link from "next/link";
import { useActionState, useRef, useState } from "react";
import { addComment, addVoiceComment, deleteComment } from "@/actions/posts";
import { clock, VoicePlayer } from "@/components/messages/voice-player";
import { Avatar, PersonName } from "@/components/profile/avatar";
import { Button, SubmitButton } from "@/components/ui/button";
import { Notice } from "@/components/ui/field";
import { timeAgo } from "@/lib/locale";
import { postImageUrl } from "@/lib/media";
import { playSound } from "@/lib/sounds";
import type { ActionState, Comment, CommentsFrom } from "@/lib/types";
import { LIMITS } from "@/lib/validation";
import { uploadVoice, useRecorder, type Voice } from "@/lib/voice";
import { ItemMenu } from "./post-menu";

type Props = { postId: string; postAuthorId: string; me: string; comments: Comment[]; canComment: boolean; from: CommentsFrom };

export function CommentForm({ me, postId, parentId, focus = Boolean(parentId), onDone }: { me: string; postId: string; parentId?: string; focus?: boolean; onDone?: () => void }) {
  const [text, setText] = useState("");
  const [voice, setVoice] = useState<Voice | null>(null);
  const [sending, setSending] = useState(false);
  const [voiceError, setVoiceError] = useState("");
  const sendOnStop = useRef(false);
  const recorder = useRecorder((recorded) => {
    setVoice(recorded);
    // Après une minute, l'enregistrement s'arrête seul et attend l'envoi.
    if (sendOnStop.current) void sendVoice(recorded);
  }, LIMITS.voiceComment);

  async function record() {
    setVoiceError("");
    sendOnStop.current = false;
    setVoiceError((await recorder.start()) ?? "");
  }
  function dropVoice() {
    if (voice) URL.revokeObjectURL(voice.url);
    setVoice(null);
    setVoiceError("");
  }
  async function sendVoice(spoken: Voice) {
    setSending(true);
    setVoiceError("");
    try {
      const { path, seconds } = await uploadVoice(me, spoken, "post-media");
      const result = await addVoiceComment({ post_id: postId, parent_id: parentId ?? null, media_path: path, media_seconds: seconds });
      if (result.ok) {
        URL.revokeObjectURL(spoken.url);
        setVoice(null);
        void playSound("comment");
        onDone?.();
      } else {
        setVoiceError(result.message ?? "");
      }
    } catch (cause) {
      console.error("Envoi impossible", cause);
      setVoiceError("L'envoi a échoué. Votre enregistrement est conservé : vérifiez votre connexion et réessayez.");
    }
    setSending(false);
  }

  const [state, action] = useActionState(async (previous: ActionState, form: FormData) => {
    const result = await addComment(previous, form).catch(() => ({ ok: false, message: "Connexion interrompue. Réessayez." }));
    if (result.ok) {
      void playSound("comment");
      setText("");
      onDone?.();
    }
    return result;
  }, { ok: false });
  const id = `comment-${parentId ?? postId}`;
  if (recorder.seconds !== null || voice) {
    return (
      <div className="space-y-3">
        <div className="flex items-center gap-2">
          <button
            type="button"
            aria-label={voice ? "Supprimer l'enregistrement" : "Annuler l'enregistrement"}
            disabled={sending}
            onClick={voice ? dropVoice : recorder.cancel}
            className="grid size-11 shrink-0 place-items-center rounded-full text-danger"
          >
            <Trash2 className="size-6" strokeWidth={1.6} aria-hidden />
          </button>
          {voice ? (
            <div className="min-w-0 flex-1">
              <VoicePlayer src={voice.url} seconds={voice.seconds} />
            </div>
          ) : (
            <p role="status" className="flex flex-1 items-center gap-2">
              <span className="size-3 animate-pulse rounded-full bg-ruby" aria-hidden />
              <span className="tabular-nums">
                {clock(recorder.seconds ?? 0)} / {clock(LIMITS.voiceComment)}
              </span>
            </p>
          )}
          <Button
            pending={sending}
            aria-label="Envoyer le commentaire vocal"
            onClick={() => {
              if (voice) return void sendVoice(voice);
              sendOnStop.current = true;
              recorder.stop();
            }}
          >
            {!sending && <SendHorizontal className="size-5" aria-hidden />}
          </Button>
        </div>
        {voiceError && <Notice>{voiceError}</Notice>}
      </div>
    );
  }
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
          autoFocus={focus}
          maxLength={LIMITS.comment}
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder={parentId ? "Votre réponse" : "Votre commentaire"}
          className="field max-h-48 resize-none field-sizing-content"
        />
        {text.trim() ? (
          <SubmitButton>Envoyer</SubmitButton>
        ) : (
          <Button aria-label="Enregistrer un commentaire vocal" onClick={record}>
            <Mic className="size-5" aria-hidden />
          </Button>
        )}
      </div>
      {!state.ok && state.message && <Notice>{state.message}</Notice>}
      {voiceError && <Notice>{voiceError}</Notice>}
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
          {comment.media_path && comment.media_seconds ? (
            <div className="max-w-72 pt-1">
              <VoicePlayer src={postImageUrl(comment.media_path)} seconds={comment.media_seconds} />
            </div>
          ) : (
            <p dir="auto" className="whitespace-pre-wrap break-words leading-relaxed">
              {comment.body}
            </p>
          )}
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
        <CommentForm me={context.me} postId={context.postId} />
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
                <CommentForm me={context.me} postId={context.postId} parentId={root.id} onDone={() => setReplyTo(null)} />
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
