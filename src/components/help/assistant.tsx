"use client";

import { SendHorizontal, Sparkles } from "lucide-react";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { askAssistant } from "@/actions/assistant";
import { Button } from "@/components/ui/button";
import { Notice } from "@/components/ui/field";
import { GEMS } from "@/components/ui/gems";

type Message = { role: "user" | "assistant"; content: string };

const EXAMPLES = ["Comment publier une photo ?", "Comment rendre mon compte privé ?", "Comment faire une publicité ?"];

export function Assistant() {
  const [messages, setMessages] = useState<Message[]>([]);
  const [question, setQuestion] = useState("");
  const [asked, setAsked] = useState("");
  const [error, setError] = useState("");
  const last = useRef<HTMLLIElement>(null);

  useEffect(() => {
    if (messages.length) last.current?.scrollIntoView({ block: "nearest", behavior: "smooth" });
  }, [messages, asked]);

  async function ask(text: string) {
    const content = text.trim();
    if (!content || asked) return;
    setAsked(content);
    setQuestion("");
    setError("");
    const user: Message = { role: "user", content };
    // Les trois derniers échanges suffisent pour suivre la conversation.
    const result = await askAssistant([...messages.slice(-6), user]).catch(() => ({ ok: false, message: "Connexion interrompue. Réessayez." }));
    setAsked("");
    if (result?.ok && result.message) {
      setMessages([...messages, user, { role: "assistant", content: result.message }]);
    } else {
      setQuestion(content);
      setError(result?.message ?? "Réessayez.");
    }
  }

  const shown = asked ? [...messages, { role: "user" as const, content: asked }] : messages;
  return (
    <section aria-labelledby="assistant" className="sheet space-y-4 p-4 sm:p-6">
      <div className="flex items-center gap-3">
        <span className={`grid size-11 shrink-0 place-items-center rounded-2xl border ${GEMS.amethyst}`}>
          <Sparkles className="size-6" strokeWidth={1.6} aria-hidden />
        </span>
        <div>
          <h2 id="assistant" className="font-display text-xl">
            Assistant VELORA
          </h2>
          <p className="text-sm text-muted">Une intelligence artificielle, pas une personne. Elle peut se tromper.</p>
        </div>
      </div>
      {shown.length > 0 ? (
        <ul className="space-y-3" aria-live="polite">
          {shown.map((message, i) => (
            <li
              key={i}
              ref={i === shown.length - 1 ? last : undefined}
              dir="auto"
              className={`w-fit max-w-[90%] scroll-mb-24 whitespace-pre-wrap break-words rounded-2xl px-4 py-3 leading-relaxed ${message.role === "user" ? "ml-auto bg-accent/15" : "bg-raised"}`}
            >
              <span className="sr-only">{message.role === "user" ? "Vous : " : "Assistant : "}</span>
              {message.content}
            </li>
          ))}
          {asked && <li className="text-sm text-muted">L&apos;assistant écrit…</li>}
        </ul>
      ) : (
        <div className="flex flex-wrap gap-2">
          {EXAMPLES.map((example) => (
            <button key={example} type="button" onClick={() => ask(example)} className="min-h-11 rounded-full border border-line px-4 text-left text-sm hover:border-accent">
              {example}
            </button>
          ))}
        </div>
      )}
      {error && <Notice>{error}</Notice>}
      <form
        className="flex items-end gap-2"
        onSubmit={(event: FormEvent) => {
          event.preventDefault();
          void ask(question);
        }}
      >
        <textarea
          aria-label="Votre question"
          placeholder="Écrivez votre question"
          rows={2}
          maxLength={500}
          value={question}
          onChange={(event) => setQuestion(event.target.value)}
          className="field min-w-0 flex-1 resize-none"
        />
        <Button type="submit" pending={Boolean(asked)} disabled={!question.trim()} aria-label="Envoyer la question">
          {!asked && <SendHorizontal className="size-5" aria-hidden />}
        </Button>
      </form>
      <p className="text-sm text-muted">N&apos;écrivez ni mot de passe ni code secret. VELORA n&apos;enregistre pas cette conversation.</p>
    </section>
  );
}
