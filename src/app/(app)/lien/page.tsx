import { ShieldAlert } from "lucide-react";
import { notFound, redirect } from "next/navigation";
import { buttonClass } from "@/components/ui/button-class";
import { isOwnLink, linkWarnings, parseLink } from "@/lib/links";
import { requireMember } from "@/lib/session";
import { safePath } from "@/lib/validation";

export const metadata = { title: "Vous quittez VELORA" };

/** Ne redirige jamais seule vers un autre site : le membre lit d'abord le vrai nom du site. */
export default async function LeavingPage({ searchParams }: { searchParams: Promise<{ vers?: string | string[] }> }) {
  await requireMember();
  const url = parseLink((await searchParams).vers);
  if (!url) notFound();
  if (isOwnLink(url)) redirect(safePath(url.pathname + url.search));
  const warnings = linkWarnings(url);
  return (
    <div className="sheet space-y-5 p-5">
      <h1 className="font-display text-2xl font-light">Vous quittez VELORA</h1>
      <p>Un membre a écrit ce lien. Il mène vers le site :</p>
      <p className="break-all rounded-xl bg-raised p-4 text-xl font-semibold">{url.host}</p>
      <p className="max-h-24 overflow-y-auto break-all text-sm text-muted">{url.href}</p>
      {warnings.length > 0 && (
        <div role="alert" className="flex gap-3 rounded-xl border border-danger p-4 text-danger">
          <ShieldAlert className="size-5 shrink-0" aria-hidden />
          <ul className="space-y-1">
            {warnings.map((w) => (
              <li key={w}>{w}</li>
            ))}
          </ul>
        </div>
      )}
      <p className="text-muted">
        VELORA n&apos;a pas vérifié ce site. N&apos;y écrivez jamais votre mot de passe VELORA, ni votre code secret Orange Money, Moov Money ou de carte.
      </p>
      <a href={url.href} rel="noopener noreferrer nofollow" className={buttonClass("line")}>
        Continuer vers ce site
      </a>
      <p className="text-sm text-muted">Un doute ? Fermez simplement cette page et signalez le message.</p>
    </div>
  );
}
