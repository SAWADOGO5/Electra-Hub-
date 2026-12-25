import type { MetadataRoute } from "next";
import { PUBLIC_URL } from "@/lib/env";
import { getWebIndex } from "@/lib/web";

const PAGES = ["/", "/boutiques", "/installer", "/inscription", "/aide", "/regles", "/conditions", "/confidentialite", "/supprimer-mon-compte", "/protection-des-enfants"];

/** Plan du site lu par Google : pages d'information, puis boutiques et produits rendus publics par leur vendeur. */
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const { shops, products } = await getWebIndex();
  return [...PAGES, ...shops.map((id) => `/boutique/${id}`), ...products.map((id) => `/produit/${id}`)].map((path) => ({ url: `${PUBLIC_URL}${path}` }));
}
