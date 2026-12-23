import { linkThrough } from "@/lib/links";

/** Rend les adresses cliquables ; elles viennent d'un membre, donc passent par la page d'alerte. */
export function WithLinks({ text }: { text: string }) {
  return text.split(/(https?:\/\/[^\s<>"]+)/g).map((part, i) =>
    i % 2 ? (
      <a key={i} href={linkThrough(part)} target="_blank" rel="noopener noreferrer nofollow" className="break-all text-accent underline underline-offset-4">
        {part}
      </a>
    ) : (
      part
    ),
  );
}
