import Link from "next/link";
import type { ReactNode } from "react";
import { ContactButtons } from "@/components/help/contact";

/** Date affichée en haut des trois textes : à changer à chaque modification. */
const UPDATED = "23 décembre 2026";

export const LEGAL_PAGES = [
  { href: "/conditions", label: "Conditions d'utilisation" },
  { href: "/confidentialite", label: "Confidentialité" },
  { href: "/regles", label: "Règles de la communauté" },
  { href: "/protection-des-enfants", label: "Protection des enfants" },
] as const;

export function LegalLinks({ className = "" }: { className?: string }) {
  return (
    <nav aria-label="Informations légales">
      <ul className={`flex flex-wrap gap-x-6 text-sm text-muted ${className}`}>
        {[...LEGAL_PAGES, { href: "/aide", label: "Aide et contact" }].map(({ href, label }) => (
          <li key={href}>
            <Link href={href} className="inline-flex min-h-11 items-center underline underline-offset-4 hover:text-text">
              {label}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}

export function LegalPage({ title, intro, children }: { title: string; intro: string; children: ReactNode }) {
  return (
    <article className="space-y-8">
      <header className="space-y-3">
        <h1 className="font-display text-3xl font-light sm:text-4xl">{title}</h1>
        <p className="text-lg leading-relaxed">{intro}</p>
        <p className="rounded-xl border border-line px-4 py-3 text-sm text-muted">
          Version provisoire du {UPDATED}, pour la phase d&apos;essai de VELORA. Elle sera relue par un juriste avant l&apos;ouverture au
          grand public.
        </p>
      </header>
      {children}
    </article>
  );
}

export function LegalSection({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="space-y-3 leading-relaxed [&_li]:pl-1 [&_ul]:list-disc [&_ul]:space-y-2 [&_ul]:pl-5 [&_ul]:marker:text-accent">
      <h2 className="font-display text-xl">{title}</h2>
      {children}
    </section>
  );
}

/** Le nom du responsable n'est pas encore connu : on le dit au lieu d'en inventer un. */
export function ContactSection() {
  return (
    <LegalSection title="Nous contacter">
      <p>Pour toute question sur VELORA ou sur vos données, écrivez-nous ou appelez-nous.</p>
      <ContactButtons />
      <p>VELORA est en phase d&apos;essai. Le nom du responsable sera affiché ici avant l&apos;ouverture au grand public.</p>
    </LegalSection>
  );
}
