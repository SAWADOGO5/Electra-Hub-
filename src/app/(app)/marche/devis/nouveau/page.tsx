import Link from "next/link";
import { RequestForm } from "@/components/market/quote-actions";
import { countries } from "@/lib/locale";
import { requireMember } from "@/lib/session";

export const metadata = { title: "Demander un devis" };

export default async function NewRequestPage({ searchParams }: { searchParams: Promise<{ titre?: string | string[] }> }) {
  const me = await requireMember();
  const { titre } = await searchParams;
  return (
    <div className="space-y-4">
      <h1 className="px-1 font-display text-2xl font-light">Demander un devis</h1>
      <section className="sheet space-y-5 p-4 sm:p-5">
        <p className="text-sm text-muted">
          Gratuit, à partir de 18 ans. Votre demande est visible 30 jours par tous les membres, avec votre nom. Les boutiques répondent avec leur prix ; vous choisissez, sans obligation d&apos;acheter. Certains produits sont interdits :{" "}
          <Link href="/regles" className="text-accent underline underline-offset-4">
            voir les règles
          </Link>
          .
        </p>
        <RequestForm title={typeof titre === "string" ? titre.slice(0, 80) : ""} country={me.country ?? "BF"} countries={countries()} />
      </section>
    </div>
  );
}
