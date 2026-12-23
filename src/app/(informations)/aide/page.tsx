import { ChevronDown } from "lucide-react";
import Link from "next/link";
import { Suspense } from "react";
import { Assistant } from "@/components/help/assistant";
import { ContactButtons } from "@/components/help/contact";
import { InstantHelp } from "@/components/help/instant-help";
import { buttonClass } from "@/components/ui/button-class";
import { isAssistantReady } from "@/lib/assistant";
import { HELP } from "@/lib/help";
import { getAccount } from "@/lib/session";
import { isStoreApp } from "@/lib/store";

export const metadata = { title: "Aide et contact" };

/** Affiché seulement quand le service d'IA répond. Réservé aux membres, pour limiter le coût. */
async function AssistantSection() {
  const [account, ready, store] = await Promise.all([getAccount(), isAssistantReady(), isStoreApp()]);
  // L'assistant connaît les étapes de paiement : il reste sur le site.
  if (store || !ready || account?.suspension) return null;
  if (account) return <Assistant />;
  return (
    <section className="sheet space-y-4 p-4 sm:p-6">
      <h2 className="font-display text-xl">Assistant VELORA</h2>
      <p className="text-muted">Une intelligence artificielle répond aux questions des membres connectés.</p>
      <Link href="/connexion?suite=%2Faide" className={buttonClass("line")}>
        Se connecter
      </Link>
    </section>
  );
}

export default async function HelpPage() {
  const store = await isStoreApp();
  return (
    <div className="space-y-6">
      <header className="space-y-2">
        <h1 className="font-display text-3xl font-light sm:text-4xl">Aide et contact</h1>
        <p className="text-lg text-muted">Une difficulté sur VELORA ? Trouvez la réponse ici, ou parlez-nous.</p>
      </header>
      <InstantHelp store={store} />
      <Suspense fallback={null}>
        <AssistantSection />
      </Suspense>
      <section aria-labelledby="contact" className="sheet space-y-4 p-4 sm:p-6">
        <h2 id="contact" className="font-display text-xl">
          Parler à une personne
        </h2>
        <p className="text-muted">Écrivez-nous ou appelez-nous. L&apos;équipe ne vous demandera jamais votre mot de passe ni votre code secret Mobile Money.</p>
        <ContactButtons />
      </section>
      <section aria-labelledby="questions" className="space-y-3">
        <h2 id="questions" className="font-display text-xl">
          Questions fréquentes
        </h2>
        <div className="sheet divide-y divide-line px-4 sm:px-6">
          {HELP.filter((h) => !store || !h.web).map(({ question, answer }) => (
            <details key={question} className="group">
              <summary className="flex min-h-14 cursor-pointer list-none items-center justify-between gap-3 py-3 font-semibold [&::-webkit-details-marker]:hidden">
                {question}
                <ChevronDown className="size-5 shrink-0 text-accent transition-transform group-open:rotate-180" aria-hidden />
              </summary>
              <p className="pb-4 leading-relaxed">{answer}</p>
            </details>
          ))}
        </div>
      </section>
    </div>
  );
}
