import Link from "next/link";
import { ListingForm } from "@/components/market/listing-form";
import { countries } from "@/lib/locale";
import { requireMember } from "@/lib/session";

export const metadata = { title: "Vendre" };

export default async function SellPage() {
  const me = await requireMember();
  return (
    <div className="space-y-4">
      <h1 className="px-1 font-display text-2xl font-light">Vendre</h1>
      <section className="sheet space-y-5 p-4 sm:p-5">
        <p className="text-sm text-muted">
          C&apos;est gratuit, à partir de 18 ans. Votre annonce est visible par tous les membres, même si votre compte est privé. Certains articles sont interdits :{" "}
          <Link href="/regles" className="text-accent underline underline-offset-4">
            voir les règles
          </Link>
          .
        </p>
        <ListingForm me={me.id} country={me.country ?? "BF"} countries={countries()} />
      </section>
    </div>
  );
}
