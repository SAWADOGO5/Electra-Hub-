"use client";

import { ImagePlus, Mic, SendHorizontal, Trash2 } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { loadOlderGroupMessages } from "@/actions/groups";
import { answerMessageRequest, deleteMessage, loadOlderMessages, sendMessage } from "@/actions/messages";
import { REFRESH_BADGES } from "@/components/layout/navigation";
import { clock, VoicePlayer } from "@/components/messages/voice-player";
import { ItemMenu } from "@/components/posts/post-menu";
import { Button } from "@/components/ui/button";
import { Notice } from "@/components/ui/field";
import { WithLinks } from "@/components/ui/with-links";
import { messageMediaUrl } from "@/lib/media";
import { playSound } from "@/lib/sounds";
import { createClient } from "@/lib/supabase/client";
import { eventText } from "@/lib/group-events";
import type { ConversationState, Message, Person } from "@/lib/types";
import { uploadImage } from "@/lib/upload";
import { LIMITS, MESSAGES_PAGE } from "@/lib/validation";
import { uploadVoice, useRecorder, type Voice } from "@/lib/voice";

const time = (iso: string) => Date.parse(iso);
const merge = (a: Message[], b: Message[]) =>
  [...new Map([...a, ...b].map((m) => [m.id, m])).values()].sort((x, y) => time(x.created_at) - time(y.created_at) || (x.id < y.id ? -1 : 1));

const FAST = 4_000;
const SLOW = 15_000;
const LOST = "Connexion interrompue. Réessayez.";

type Sync = { accepted: boolean; read_at: string | null; messages: Message[] };

/** L'heure dépend du fuseau du téléphone : elle n'est affichée qu'une fois la page ouverte. */
const useOnDevice = () =>
  useSyncExternalStore(
    () => () => {},
    () => true,
    () => false,
  );

type SyncGroup = { can_write: boolean; messages: Message[] };

/** Une conversation à deux, ou un groupe : mêmes messages, mêmes outils. */
type Chat = { kind: "person"; person: Person; state: ConversationState } | { kind: "group"; id: string; canWrite: boolean };
type Props = { me: string; chat: Chat; first: Message[]; hasOlder: boolean };

export function Thread({ me, chat, first, hasOlder }: Props) {
  const group = chat.kind === "group";
  const person = group ? null : chat.person;
  const target = group ? chat.id : chat.person.id;
  const router = useRouter();
  const [messages, setMessages] = useState(first);
  const [id, setId] = useState(group ? chat.id : chat.state.id);
  const [write, setWrite] = useState<ConversationState["write"]>(group ? (chat.canWrite ? "yes" : "no") : chat.state.write);
  const [request, setRequest] = useState(!group && chat.state.request);
  const [left, setLeft] = useState(false);
  const [readAt, setReadAt] = useState<string | null>(null);
  const [older, setOlder] = useState(hasOlder);
  const [busy, setBusy] = useState<"" | "older" | "send" | "answer">("");
  const [error, setError] = useState("");
  const [text, setText] = useState("");
  const [photo, setPhoto] = useState<{ file: File; preview: string } | null>(null);
  const [voice, setVoice] = useState<Voice | null>(null);
  const sendOnStop = useRef(false);
  const picker = useRef<HTMLInputElement>(null);
  const bottom = useRef<HTMLDivElement>(null);
  const onDevice = useOnDevice();

  const recorder = useRecorder((recorded) => {
    setVoice(recorded);
    if (sendOnStop.current) void send(recorded);
  });
  const recording = recorder.seconds !== null;
  const isRecording = useRef(false);
  useEffect(() => {
    isRecording.current = recording;
  }, [recording]);

  // --- Nouveautés : lues directement dans la base, avec les droits du membre. ---
  const supabase = useMemo(() => createClient(), []);
  const known = useRef(messages);
  useEffect(() => {
    known.current = messages;
  }, [messages]);
  const sync = useCallback(async (): Promise<boolean> => {
    if (!id) return false;
    const since = known.current.reduce((last, m) => (time(m.updated_at) > time(last) ? m.updated_at : last), new Date(0).toISOString());
    const { data, error: failed } = await supabase.rpc(group ? "sync_group" : "sync_conversation", { p_id: id, p_since: since });
    if (failed) {
      if (group && failed.message === "content_gone") setLeft(true);
      return false;
    }
    const news = data as Sync | SyncGroup;
    if ("can_write" in news) {
      setLeft(false);
      setWrite(news.can_write ? "yes" : "no");
    } else {
      setReadAt(news.read_at);
      if (news.accepted) setWrite((w) => (w === "waiting" ? "yes" : w));
    }
    const before = new Map(known.current.map((m) => [m.id, m.updated_at]));
    const changed = news.messages.filter((m) => before.get(m.id) !== m.updated_at);
    if (!changed.length) return false;
    if (changed.some((m) => m.author_id !== me && !m.event && !before.has(m.id)) && !isRecording.current) void playSound("message");
    setMessages((current) => merge(current, changed));
    return true;
  }, [id, group, me, supabase]);

  useEffect(() => {
    if (!id) return;
    let timer: ReturnType<typeof setTimeout>;
    let stopped = false;
    let running = false;
    let active = Date.now();
    const run = async () => {
      clearTimeout(timer);
      if (running || stopped) return;
      // Rien n'est demandé, ni marqué comme lu, quand l'écran est éteint.
      if (document.visibilityState === "visible") {
        running = true;
        if (await sync().catch(() => false)) active = Date.now();
        running = false;
      }
      if (!stopped) timer = setTimeout(run, Date.now() - active < 120_000 ? FAST : SLOW);
    };
    const wake = () => {
      active = Date.now();
      void run();
    };
    void run().then(() => window.dispatchEvent(new Event(REFRESH_BADGES)));
    document.addEventListener("visibilitychange", wake);
    navigator.serviceWorker?.addEventListener("message", wake);
    return () => {
      stopped = true;
      clearTimeout(timer);
      document.removeEventListener("visibilitychange", wake);
      navigator.serviceWorker?.removeEventListener("message", wake);
    };
  }, [id, sync]);

  // --- Défilement : en bas à l'ouverture et à chaque nouveau message, sauf si on relit plus haut. ---
  const lastId = messages.at(-1)?.id;
  const opened = useRef(false);
  useLayoutEffect(() => {
    const page = document.documentElement;
    const nearBottom = page.scrollHeight - page.scrollTop - page.clientHeight < 400;
    if (!opened.current || nearBottom) bottom.current?.scrollIntoView({ block: "end" });
    opened.current = true;
  }, [lastId]);

  async function showOlder() {
    const oldest = messages[0];
    if (!id || !oldest) return;
    setBusy("older");
    const page = document.documentElement;
    const height = page.scrollHeight;
    try {
      const more = await (group ? loadOlderGroupMessages : loadOlderMessages)(id, { at: oldest.created_at, id: oldest.id });
      setOlder(more.length === MESSAGES_PAGE);
      setMessages((current) => merge(more, current));
      // Garde sous les yeux le message que l'on lisait.
      requestAnimationFrame(() => window.scrollBy(0, page.scrollHeight - height));
    } catch {
      setError(LOST);
    }
    setBusy("");
  }

  function pick(file: File | undefined) {
    if (photo) URL.revokeObjectURL(photo.preview);
    setPhoto(file?.type.startsWith("image/") ? { file, preview: URL.createObjectURL(file) } : null);
  }

  function dropVoice() {
    if (voice) URL.revokeObjectURL(voice.url);
    setVoice(null);
  }

  async function record() {
    setError("");
    sendOnStop.current = false;
    const problem = await recorder.start();
    if (problem) setError(problem);
  }

  /** Un message vocal part seul ; un texte peut accompagner une photo. */
  async function send(spoken: Voice | null = voice) {
    if (busy || (!text.trim() && !photo && !spoken)) return;
    setBusy("send");
    setError("");
    try {
      const media = spoken ? await uploadVoice(me, spoken) : photo ? await uploadImage("message-media", me, photo.file, 1600) : null;
      const result = await sendMessage({ to: target, group, body: spoken ? "" : text, media });
      if (result.ok && result.sent) {
        const { sent } = result;
        setMessages((current) => merge(current, [sent]));
        if (sent.conversation_id) setId(sent.conversation_id);
        if (spoken) {
          URL.revokeObjectURL(spoken.url);
          setVoice(null);
        } else {
          setText("");
          pick(undefined);
        }
        setRequest(false);
        setWrite((w) => (w === "request" ? "waiting" : w));
        void playSound("comment");
        requestAnimationFrame(() => bottom.current?.scrollIntoView({ block: "end" }));
      } else {
        // Le fichier déjà envoyé ne sert plus à rien.
        if (media) void supabase.storage.from("message-media").remove([media.path]);
        setError(result.message ?? LOST);
      }
    } catch (cause) {
      console.error("Envoi impossible", cause);
      setError("L'envoi a échoué. Votre message est conservé : vérifiez votre connexion et réessayez.");
    }
    setBusy("");
  }

  async function answer(accept: boolean) {
    if (!id) return;
    setBusy("answer");
    const result = await answerMessageRequest(id, accept).catch(() => ({ ok: false, message: LOST }));
    setBusy("");
    if (!result.ok) return setError(result.message ?? LOST);
    setRequest(false);
    if (!accept) router.push("/messages");
  }

  async function remove(messageId: string) {
    const result = await deleteMessage(messageId);
    if (result.ok) {
      setMessages((current) =>
        current.map((m) => (m.id === messageId ? { ...m, body: "", media_path: null, media_width: null, media_height: null, media_seconds: null, deleted_at: new Date().toISOString() } : m)),
      );
    }
    return result;
  }

  const lastMine = messages.findLast((m) => m.author_id === me && !m.deleted_at && !m.event);
  const day = (iso: string) => new Date(iso).toLocaleDateString("fr", { weekday: "long", day: "numeric", month: "long" });
  const canWrite = write === "yes" || write === "request";
  return (
    <>
      <div className="flex-1 py-4">
        {older && (
          <div className="pb-4 text-center">
            <Button variant="line" pending={busy === "older"} onClick={showOlder}>
              Messages plus anciens
            </Button>
          </div>
        )}
        {messages.length === 0 && (
          <p className="mx-auto max-w-sm py-10 text-center text-[#a89f8f]">
            {person ? `Écrivez votre premier message à ${person.display_name}.` : "Écrivez le premier message du groupe."} Les autres membres ne voient pas cette conversation. Elle
            n&apos;est pas chiffrée de bout en bout : n&apos;y écrivez aucun code secret.
          </p>
        )}
        <ol aria-live="polite" className="space-y-2">
          {messages.map((m, i) => {
            const mine = m.author_id === me;
            const previous = messages[i - 1];
            const newDay = onDevice && (i === 0 || day(messages[i - 1]!.created_at) !== day(m.created_at));
            const dayLine = newDay && <p className="py-3 text-center text-sm text-[#a89f8f]">{day(m.created_at)}</p>;
            if (m.event) {
              return (
                <li key={m.id}>
                  {dayLine}
                  <p className="py-1 text-center text-sm text-[#a89f8f]">{eventText(m.event, mine ? null : (m.author?.display_name ?? "Un membre"))}</p>
                </li>
              );
            }
            const author = mine ? "Vous" : (person ?? m.author)?.display_name;
            // Dans un groupe, le nom n'est répété que si la personne change.
            const named = group && !mine && m.author && (newDay || previous?.event || previous?.author_id !== m.author_id);
            return (
              <li key={m.id}>
                {dayLine}
                <div className={`flex flex-wrap items-center ${mine ? "flex-row-reverse" : ""}`}>
                  <div className={`sheet w-fit max-w-[80%] overflow-hidden rounded-3xl! ${mine ? "rounded-br-md! border-accent!" : "rounded-bl-md!"}`}>
                    {named ? (
                      <Link href={`/u/${m.author!.username}`} className="block truncate px-4 pt-2.5 text-sm font-semibold text-accent">
                        {author}
                      </Link>
                    ) : (
                      <span className="sr-only">{author} : </span>
                    )}
                    {m.media_path && m.media_seconds && (
                      <div className="px-3 pt-3">
                        <VoicePlayer src={messageMediaUrl(m.media_path)} seconds={m.media_seconds} />
                      </div>
                    )}
                    {m.media_path && !m.media_seconds && (
                      <a href={messageMediaUrl(m.media_path)} target="_blank" rel="noreferrer">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img src={messageMediaUrl(m.media_path)} alt="Photo" width={m.media_width!} height={m.media_height!} className="h-auto max-h-96 w-full bg-raised object-cover" />
                      </a>
                    )}
                    {m.deleted_at ? (
                      <p className="px-4 pt-2.5 italic text-muted">Message supprimé</p>
                    ) : (
                      m.body && (
                        <p dir="auto" className="whitespace-pre-wrap break-words px-4 pt-2.5 leading-relaxed">
                          <WithLinks text={m.body} />
                        </p>
                      )
                    )}
                    {m.removed_at && <p className="px-4 pt-2 text-sm text-danger">Retiré par la modération : vous seul le voyez.</p>}
                    <p className="px-4 pb-2 pt-0.5 text-right text-xs text-muted">
                      {onDevice && <time dateTime={m.created_at}>{new Date(m.created_at).toLocaleTimeString("fr", { hour: "2-digit", minute: "2-digit" })}</time>}
                      {m === lastMine && (!group && readAt && time(readAt) >= time(m.created_at) ? " · Lu" : " · Envoyé")}
                    </p>
                  </div>
                  {!m.deleted_at && <ItemMenu target="message_id" id={m.id} canReport={!mine} onDelete={mine ? () => remove(m.id) : undefined} />}
                </div>
              </li>
            );
          })}
        </ol>
        <div ref={bottom} className="scroll-mb-48" />
      </div>

      <div className="sticky bottom-[calc(3.75rem+env(safe-area-inset-bottom))] z-10 -mx-3 space-y-3 border-t border-[#2f2a23] bg-night px-3 py-3 sm:-mx-4 sm:px-4 lg:bottom-0">
        {error && <Notice>{error}</Notice>}
        {left ? (
          <p className="py-2 text-center text-[#a89f8f]">Vous n&apos;êtes plus membre de ce groupe.</p>
        ) : request && person ? (
          <div className="sheet space-y-3 p-4">
            <p>
              <strong>{person.display_name}</strong> souhaite vous écrire. Vous ne suivez pas cette personne. Ne donnez jamais de code secret ni
              d&apos;argent à un inconnu.
            </p>
            <div className="flex flex-wrap gap-2">
              <Button pending={busy === "answer"} onClick={() => answer(true)}>
                Accepter
              </Button>
              <Button variant="line" pending={busy === "answer"} onClick={() => answer(false)}>
                Refuser
              </Button>
            </div>
          </div>
        ) : recording ? (
          <div className="flex items-center gap-3">
            <button type="button" aria-label="Annuler l'enregistrement" onClick={recorder.cancel} className="grid size-11 shrink-0 place-items-center rounded-full text-danger">
              <Trash2 className="size-6" strokeWidth={1.6} aria-hidden />
            </button>
            <p role="status" className="flex flex-1 items-center gap-2 text-ivory">
              <span className="size-3 animate-pulse rounded-full bg-ruby" aria-hidden />
              Enregistrement
            </p>
            <span className="tabular-nums text-[#a89f8f]">
              {clock(recorder.seconds!)} / {clock(LIMITS.voice)}
            </span>
            <Button
              aria-label="Envoyer le message vocal"
              onClick={() => {
                sendOnStop.current = true;
                recorder.stop();
              }}
            >
              <SendHorizontal className="size-5" aria-hidden />
            </Button>
          </div>
        ) : voice ? (
          <div className="sheet flex items-center gap-2 p-3">
            <button type="button" aria-label="Supprimer l'enregistrement" disabled={busy === "send"} onClick={dropVoice} className="grid size-11 shrink-0 place-items-center rounded-full text-danger">
              <Trash2 className="size-6" strokeWidth={1.6} aria-hidden />
            </button>
            <div className="min-w-0 flex-1">
              <VoicePlayer src={voice.url} seconds={voice.seconds} />
            </div>
            <Button pending={busy === "send"} aria-label="Envoyer le message vocal" onClick={() => send()}>
              {busy !== "send" && <SendHorizontal className="size-5" aria-hidden />}
            </Button>
          </div>
        ) : canWrite ? (
          <form
            className="space-y-3"
            onSubmit={(e) => {
              e.preventDefault();
              void send();
            }}
          >
            {write === "request" && (
              <p className="text-sm text-[#a89f8f]">Cette personne ne vous suit pas : envoyez un seul texte. Elle pourra accepter ou refuser.</p>
            )}
            {photo && (
              <div className="flex items-center gap-3">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={photo.preview} alt="Photo à envoyer" className="size-20 rounded-xl object-cover" />
                <Button variant="quiet" onClick={() => pick(undefined)}>
                  Retirer la photo
                </Button>
              </div>
            )}
            <div className="flex items-end gap-2">
              {write === "yes" && (
                <>
                  <input
                    ref={picker}
                    type="file"
                    accept="image/*"
                    hidden
                    aria-label="Ajouter une photo"
                    onChange={(e) => {
                      pick(e.target.files?.[0]);
                      e.target.value = "";
                    }}
                  />
                  <button type="button" aria-label="Choisir une photo" onClick={() => picker.current?.click()} className="grid size-11 shrink-0 place-items-center rounded-full text-gold">
                    <ImagePlus className="size-6" strokeWidth={1.6} aria-hidden />
                  </button>
                </>
              )}
              <textarea
                aria-label="Votre message"
                placeholder="Votre message"
                dir="auto"
                rows={1}
                maxLength={LIMITS.message}
                value={text}
                onChange={(e) => setText(e.target.value)}
                className="field max-h-40 min-w-0 flex-1 resize-none field-sizing-content"
              />
              {write === "yes" && !text.trim() && !photo && busy !== "send" ? (
                <Button key="micro" aria-label="Enregistrer un message vocal" onClick={record}>
                  <Mic className="size-5" aria-hidden />
                </Button>
              ) : (
                <Button key="envoi" type="submit" pending={busy === "send"} disabled={!text.trim() && !photo} aria-label="Envoyer le message">
                  {busy !== "send" && <SendHorizontal className="size-5" aria-hidden />}
                </Button>
              )}
            </div>
          </form>
        ) : (
          <p className="py-2 text-center text-[#a89f8f]">
            {write === "waiting"
              ? "Demande envoyée. Vous pourrez continuer si cette personne accepte."
              : group
                ? "Seuls les administrateurs du groupe peuvent écrire."
                : "Ce membre reçoit seulement les messages des personnes qu'il suit."}
          </p>
        )}
      </div>
    </>
  );
}
