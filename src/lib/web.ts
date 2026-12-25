import "server-only";
import { cache } from "react";
import { createClient } from "@/lib/supabase/server";
import type { WebProductDetails, WebShop, WebShopRef } from "@/lib/types";

/** Lectures ouvertes aux visiteurs sans compte. La base ne renvoie que les boutiques ouvertes et rendues publiques. */
async function read<T>(name: string, args: Record<string, unknown> = {}): Promise<T> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc(name, args);
  if (error) throw new Error("Boutiques indisponibles");
  return data as T;
}
const byId = <T>(name: string) => cache(async (id: string): Promise<T | null> => (/^[0-9a-f-]{36}$/.test(id) ? read<T | null>(name, { p_id: id }) : null));

export const getWebShop = byId<WebShop>("web_shop");
export const getWebProduct = byId<WebProductDetails>("web_product");
export const getWebShops = () => read<WebShopRef[]>("web_shops");
export const getWebIndex = () => read<{ shops: string[]; products: string[] }>("web_index");

/** Texte court pour les résultats de recherche. */
export const excerpt = (text: string) => {
  const line = text.replace(/\s+/g, " ").trim();
  return line.length > 155 ? `${line.slice(0, 154).trimEnd()}…` : line;
};
