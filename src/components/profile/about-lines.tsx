import { Briefcase, CirclePlus, Languages, Link2, MapPin, Sparkles } from "lucide-react";
import Link from "next/link";
import { linkThrough } from "@/lib/links";
import { countryName, LANGUAGES } from "@/lib/locale";
import type { About, Entry } from "@/lib/types";

/** Toujours par la page d'alerte : l'adresse vient d'un membre. */
function Outside({ entry }: { entry: Entry }) {
  return (
    <a href={linkThrough(entry.url)} target="_blank" rel="noopener noreferrer nofollow" className="flex min-h-11 min-w-0 flex-col justify-center">
      <span className="break-words font-semibold text-accent">{entry.label}</span>
      <span className="truncate text-sm text-muted">{new URL(entry.url).hostname.replace(/^www\./, "")}</span>
    </a>
  );
}

/** Langue, pays, compétences, services et liens, à placer dans « En un coup d'œil ». */
export function AboutLines({ about, editHref }: { about: About & { language: string | null; country: string | null }; editHref: string | null }) {
  const language = LANGUAGES.find((l) => l.code === about.language)?.label;
  const empty = !about.skills.length && !about.services.length && !about.links.length;
  return (
    <>
      {language && (
        <li>
          <Languages aria-hidden />
          <span>
            <span className="text-muted">Langue :</span> {language}
          </span>
        </li>
      )}
      {about.country && (
        <li>
          <MapPin aria-hidden />
          <span>
            <span className="text-muted">Pays :</span> {countryName(about.country)}
          </span>
        </li>
      )}
      {about.skills.length > 0 && (
        <li>
          <Sparkles aria-hidden />
          <span className="min-w-0 break-words py-2">
            <span className="text-muted">Compétences :</span> {about.skills.join(", ")}
          </span>
        </li>
      )}
      {about.services.length > 0 && (
        <li className="items-start!">
          <Briefcase className="mt-2.5" aria-hidden />
          <div className="min-w-0">
            <p className="flex min-h-11 items-center text-muted">Services :</p>
            <ul>
              {about.services.map((s, i) => (
                <li key={i}>{s.url ? <Outside entry={s} /> : <span className="flex min-h-9 items-center break-words">{s.label}</span>}</li>
              ))}
            </ul>
          </div>
        </li>
      )}
      {about.links.map((l, i) => (
        <li key={i}>
          <Link2 aria-hidden />
          <Outside entry={l} />
        </li>
      ))}
      {empty && editHref && (
        <li>
          <CirclePlus aria-hidden />
          <Link href={editHref} className="flex min-h-11 items-center font-semibold text-accent">
            Ajouter services, compétences et liens
          </Link>
        </li>
      )}
    </>
  );
}
