import { Star, TriangleAlert } from "lucide-react";
import { averageLabel, missingLabel, reviewsLabel } from "@/lib/market";
import type { SellerSummary } from "@/lib/types";

export function Stars({ rating }: { rating: number }) {
  return (
    <span role="img" aria-label={`${rating} sur 5`} className="inline-flex text-accent">
      {[1, 2, 3, 4, 5].map((n) => (
        <Star key={n} className={`size-4 ${n <= rating ? "fill-current" : "opacity-35"}`} aria-hidden />
      ))}
    </span>
  );
}

/** Note moyenne du vendeur, et alertes s'il y en a. */
export function SellerScore({ summary }: { summary: SellerSummary }) {
  return (
    <span className="block text-sm">
      {summary.average === null ? (
        <span className="text-muted">Pas encore d&apos;avis</span>
      ) : (
        <span className="inline-flex items-center gap-1">
          <Star className="size-4 fill-current text-accent" aria-hidden />
          {averageLabel(summary.average)} · {reviewsLabel(summary.reviews)}
        </span>
      )}
      {summary.not_received > 0 && (
        <span className="flex items-start gap-1 text-danger">
          <TriangleAlert className="mt-0.5 size-4 shrink-0" aria-hidden />
          {missingLabel(summary.not_received)}
        </span>
      )}
    </span>
  );
}
