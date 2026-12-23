import { X } from "lucide-react";

type Props = { number: number; src: string; alt: string; onAlt: (alt: string) => void; onRemove: () => void };

/** Une photo pendant l'écriture d'une publication : la retirer ou la décrire. */
export function PhotoField({ number, src, alt, onAlt, onRemove }: Props) {
  return (
    <li className="space-y-2">
      <div className="relative">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={src} alt="" className="aspect-video w-full rounded-xl bg-raised object-cover" />
        <button
          type="button"
          aria-label={`Retirer la photo ${number}`}
          onClick={onRemove}
          className="absolute right-2 top-2 grid size-11 place-items-center rounded-full bg-night/80 text-ivory"
        >
          <X className="size-5" aria-hidden />
        </button>
      </div>
      <input
        aria-label={`Description de la photo ${number}`}
        placeholder="Décrire la photo (pour les personnes aveugles)"
        maxLength={300}
        value={alt}
        onChange={(e) => onAlt(e.target.value)}
        className="field text-sm"
      />
    </li>
  );
}
