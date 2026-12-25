import { notFound } from "next/navigation";
import { ListingForm } from "@/components/market/listing-form";
import { countries } from "@/lib/locale";
import { getListing } from "@/lib/queries";
import { requireMember } from "@/lib/session";

export const metadata = { title: "Modifier l'annonce" };

export default async function EditListingPage({ params }: { params: Promise<{ id: string }> }) {
  const [me, listing] = await Promise.all([requireMember(), params.then(({ id }) => getListing(id))]);
  if (listing?.seller.id !== me.id) notFound();
  return (
    <div className="space-y-4">
      <h1 className="px-1 font-display text-2xl font-light">{listing.page ? "Modifier le produit" : "Modifier l'annonce"}</h1>
      <section className="sheet p-4 sm:p-5">
        <ListingForm me={me.id} country={listing.country} countries={countries()} listing={listing} />
      </section>
    </div>
  );
}
