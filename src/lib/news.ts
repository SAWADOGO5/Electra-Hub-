import "server-only";
import { createClient } from "@/lib/supabase/server";

/** Mêmes sujets que la base (private.news_topic). */
export const TOPICS = { football: "Football", sport: "Sport", afrique: "Afrique", une: "À la une" } as const;
export type Topic = keyof typeof TOPICS;
export const isTopic = (value: unknown): value is Topic => typeof value === "string" && Object.hasOwn(TOPICS, value);

export type Article = { url: string; title: string; source: string; published_at: string; image: string | null };

/** Les vrais titres relevés par la base chez les médias. Jamais d'actualité inventée. */
export async function getNews(topic: Topic, limit = 30): Promise<Article[]> {
  const supabase = await createClient();
  const { data, error } = await supabase.from("news").select("url,title,source,published_at,image").eq("topic", topic).order("published_at", { ascending: false }).limit(limit);
  if (error) {
    // Les actualités sont un plus : leur panne ne doit pas bloquer le fil.
    console.error("Actualités indisponibles", error.code);
    return [];
  }
  return data;
}

export async function getArticle(url: string): Promise<Article | null> {
  const supabase = await createClient();
  const { data } = await supabase.from("news").select("url,title,source,published_at,image").eq("url", url).maybeSingle();
  return data;
}
