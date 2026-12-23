import type { NextRequest } from "next/server";
import sharp from "sharp";
import { getArticle } from "@/lib/news";

const MAX_BYTES = 10 * 1024 * 1024;
const none = () => new Response(null, { status: 404, headers: { "Cache-Control": "private, max-age=600" } });

/**
 * Vignette d'une actualité connue de la base (jamais une adresse libre). Le téléphone reçoit
 * quelques dizaines de Ko au lieu de l'original, et le média ne voit pas l'adresse IP du membre.
 */
export async function GET(request: NextRequest) {
  const article = await getArticle(request.nextUrl.searchParams.get("article") ?? "");
  if (!article?.image) return none();
  const wide = request.nextUrl.searchParams.has("grande");
  try {
    const response = await fetch(article.image, { headers: { Accept: "image/webp,image/jpeg,image/png" }, signal: AbortSignal.timeout(8000), cache: "no-store" });
    const size = Number(response.headers.get("content-length") ?? 0);
    if (!response.ok || size > MAX_BYTES || !/^image\/(jpeg|jpg|png|webp|avif)/.test(response.headers.get("content-type") ?? "")) return none();
    const image = await sharp(await response.arrayBuffer(), { limitInputPixels: 50_000_000 })
      .rotate()
      .resize(wide ? { width: 800, height: 450, fit: "cover", position: "attention" } : { width: 240, height: 240, fit: "cover", position: "attention" })
      .webp({ quality: 70 })
      .toBuffer();
    return new Response(new Uint8Array(image), { headers: { "Content-Type": "image/webp", "Cache-Control": "public, max-age=259200, s-maxage=259200, immutable" } });
  } catch (cause) {
    console.error("Image d'actualité indisponible", article.source, cause instanceof Error ? cause.name : "");
    return none();
  }
}
