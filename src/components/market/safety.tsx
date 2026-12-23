import { ShieldAlert } from "lucide-react";

/** Rappel affiché avant tout contact avec un vendeur. */
export function Safety() {
  return (
    <div className="flex gap-3 rounded-xl border border-amber/40 bg-amber/10 p-4 text-sm">
      <ShieldAlert className="size-5 shrink-0 text-amber" aria-hidden />
      <div>
        <p className="font-semibold">Pour éviter les arnaques</p>
        <ul className="list-disc space-y-1 pl-4">
          <li>Voyez l&apos;article, puis payez. N&apos;envoyez pas d&apos;argent à l&apos;avance à une personne que vous ne connaissez pas.</li>
          <li>Donnez rendez-vous dans un lieu public, en journée.</li>
          <li>Ne donnez jamais votre code secret Orange Money, Moov Money ou de carte.</li>
          <li>Gardez la discussion sur VELORA : sans réponse du vendeur ici, vous ne pourrez pas laisser d&apos;avis.</li>
        </ul>
        <p className="mt-2 text-muted">VELORA ne reçoit pas l&apos;argent des ventes et ne peut pas vous rembourser.</p>
      </div>
    </div>
  );
}
