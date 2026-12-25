import Link from "next/link";
import type { ReactNode } from "react";
import { LegalLinks } from "@/components/legal/legal";
import { Wordmark } from "@/components/ui/brand";
import { buttonClass } from "@/components/ui/button-class";

/** Boutiques et produits rendus publics par leur vendeur, lisibles sans compte. */
export default function ShowcaseLayout({ children }: { children: ReactNode }) {
  return (
    <div className="mx-auto flex min-h-dvh w-full max-w-3xl flex-col px-4 py-4">
      <header className="flex items-center justify-between gap-2">
        <Link href="/" className="inline-flex min-h-11 items-center text-lg" aria-label="VELORA, accueil">
          <Wordmark />
        </Link>
        <Link href="/connexion" className={buttonClass("quiet", "-mr-4")}>
          Se connecter
        </Link>
      </header>
      <main className="flex-1 space-y-4 py-4">{children}</main>
      <footer className="border-t border-line pt-4">
        <Link href="/boutiques" className="inline-flex min-h-11 items-center text-gold">
          Toutes les boutiques
        </Link>
        <LegalLinks />
      </footer>
    </div>
  );
}
