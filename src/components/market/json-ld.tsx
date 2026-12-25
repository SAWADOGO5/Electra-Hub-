/** Description lisible par les moteurs de recherche. « < » est échappé : un texte de vendeur ne peut pas sortir de la balise. */
export function JsonLd({ data }: { data: Record<string, unknown> }) {
  return <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify({ "@context": "https://schema.org", ...data }).replace(/</g, "\\u003c") }} />;
}
