import Link from "next/link";
import { notFound } from "next/navigation";
import { ListingGrid } from "@/components/market/listing-grid";
import { Reviews } from "@/components/market/reviews";
import { SellerScore } from "@/components/market/score";
import { Avatar, PersonName } from "@/components/profile/avatar";
import { buttonClass } from "@/components/ui/button-class";
import { getListings, getReviews, getSellerSummary } from "@/lib/queries";
import { requireMember } from "@/lib/session";
import { createClient } from "@/lib/supabase/server";
import type { Person } from "@/lib/types";
import { cursorSchema } from "@/lib/validation";

type Props = { params: Promise<{ username: string }>; searchParams: Promise<{ avant?: string; suite?: string }> };

export const metadata = { title: "Vendeur" };

export default async function SellerPage({ params, searchParams }: Props) {
  const username = decodeURIComponent((await params).username).toLowerCase();
  const { avant, suite } = await searchParams;
  const before = cursorSchema.safeParse({ at: avant, id: suite }).data ?? null;
  const me = await requireMember();
  const supabase = await createClient();
  const { data } = await supabase.from("profiles").select("id,username,display_name,avatar_path,is_verified").eq("username", username).maybeSingle();
  const seller = data as Person | null;
  const summary = seller && (await getSellerSummary(seller.id));
  if (!summary) notFound();
  const [{ items, next }, reviews] = await Promise.all([getListings({ seller: seller.id }, before), getReviews(seller.id)]);
  return (
    <div className="space-y-4">
      <section className="sheet flex items-center gap-3 p-4 sm:p-5">
        <Avatar person={seller} />
        <div className="min-w-0">
          <h1>
            <PersonName person={seller} />
          </h1>
          <SellerScore summary={summary} />
          <Link href={`/u/${seller.username}`} className="inline-flex min-h-11 items-center text-accent underline underline-offset-4">
            Voir le profil
          </Link>
        </div>
      </section>
      {items.length > 0 && <ListingGrid items={items} />}
      {next && (
        <p className="text-center">
          <Link href={`/marche/vendeur/${seller.username}?${new URLSearchParams({ avant: next.at, suite: next.id })}`} className={buttonClass("line")}>
            Annonces suivantes
          </Link>
        </p>
      )}
      <Reviews items={reviews} me={me.id} mine={seller.id === me.id} />
    </div>
  );
}
