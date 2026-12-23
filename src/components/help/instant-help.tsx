"use client";

import { Search } from "lucide-react";
import Link from "next/link";
import { useDeferredValue, useMemo, useState } from "react";
import { ContactButtons } from "@/components/help/contact";
import { searchHelp } from "@/lib/help-search";
import { buttonClass } from "@/components/ui/button-class";

const EXAMPLES = ["Je veux vendre mon téléphone", "Mot de passe oublié", "On m'a arnaqué", "Mettre mon compte en privé"];

/** Cherche dans les réponses déjà écrites, sur le téléphone. Ce n'est pas une intelligence artificielle. */
export function InstantHelp({ store }: { store: boolean }) {
  const [question, setQuestion] = useState("");
  const asked = useDeferredValue(question.trim());
  const ready = asked.length > 2;
  const [best, ...others] = useMemo(() => (ready ? searchHelp(asked, store) : []), [asked, ready, store]);
  return (
    <section aria-labelledby="instant" className="sheet space-y-4 p-4 sm:p-6">
      <div>
        <h2 id="instant" className="font-display text-xl">
          Aide instantanée
        </h2>
        <p className="text-sm text-muted">Écrivez votre problème avec vos mots. La réponse s&apos;affiche aussitôt.</p>
      </div>
      <div className="relative">
        <Search className="pointer-events-none absolute left-3 top-1/2 size-5 -translate-y-1/2 text-muted" aria-hidden />
        <input
          type="search"
          aria-label="Votre problème"
          placeholder="Exemple : je ne reçois pas l'e-mail"
          maxLength={300}
          value={question}
          onChange={(e) => setQuestion(e.target.value)}
          className="field pl-11!"
        />
      </div>
      {!ready && (
        <div className="flex flex-wrap gap-2">
          {EXAMPLES.map((example) => (
            <button key={example} type="button" onClick={() => setQuestion(example)} className="min-h-11 rounded-full border border-line px-4 text-left text-sm hover:border-accent">
              {example}
            </button>
          ))}
        </div>
      )}
      <div aria-live="polite" className="space-y-4">
        {best && (
          <article className="space-y-3 rounded-xl bg-raised p-4">
            <h3 className="font-semibold">{best.question}</h3>
            <p className="leading-relaxed">{best.answer}</p>
            {best.link && (
              <Link href={best.link.href} className={buttonClass("line")}>
                {best.link.label}
              </Link>
            )}
          </article>
        )}
        {others.length > 0 && (
          <div className="space-y-2">
            <p className="text-sm text-muted">Ce n&apos;est pas ça ? Voyez aussi :</p>
            <ul className="space-y-2">
              {others.map((o) => (
                <li key={o.question}>
                  <button type="button" onClick={() => setQuestion(o.question)} className="min-h-11 text-left text-accent underline underline-offset-4">
                    {o.question}
                  </button>
                </li>
              ))}
            </ul>
          </div>
        )}
        {ready && !best && (
          <div className="space-y-3">
            <p>Je n&apos;ai pas de réponse écrite pour cette question. Essayez avec d&apos;autres mots, ou parlez à une personne :</p>
            <ContactButtons />
          </div>
        )}
      </div>
    </section>
  );
}
