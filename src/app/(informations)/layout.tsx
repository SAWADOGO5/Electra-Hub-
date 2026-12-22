import Link from "next/link";
import type { ReactNode } from "react";
import { LegalLinks } from "@/components/legal/legal";
import { Wordmark } from "@/components/ui/brand";

/** Textes lisibles par tous, avec ou sans compte. */
export default function InformationLayout({ children }: { children: ReactNode }) {
  return (
    <div className="mx-auto flex min-h-dvh w-full max-w-2xl flex-col px-5 py-6">
      <Link href="/" className="inline-flex min-h-11 items-center self-start text-lg" aria-label="VELORA, accueil">
        <Wordmark />
      </Link>
      <main className="flex-1 py-8">{children}</main>
      <footer className="border-t border-line pt-4">
        <LegalLinks />
      </footer>
    </div>
  );
}
