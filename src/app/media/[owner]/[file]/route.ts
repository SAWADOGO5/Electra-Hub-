import type { NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";

const TYPES = { webp: "image/webp", jpg: "image/jpeg", webm: "audio/webm", m4a: "audio/mp4", mp4: "video/mp4" } as const;

/**
 * Sert une photo de publication, ou une photo ou un message vocal de conversation
 * (« ?message »), ou la capture d'un paiement (« ?paiement »), si le membre a le droit de le voir (la décision est prise par la
 * RLS du Storage). Une adresse fixe permet au téléphone de garder le fichier en
 * mémoire et de ne pas le retélécharger.
 */
export async function GET(request: NextRequest, { params }: { params: Promise<{ owner: string; file: string }> }) {
  const { owner, file } = await params;
  if (!/^[0-9a-f-]{36}$/.test(owner) || !/^[0-9a-f-]{36}\.(webp|jpg|webm|m4a|mp4)$/.test(file)) return new Response(null, { status: 404 });
  const supabase = await createClient();
  if (request.nextUrl.searchParams.has("video")) {
    // Une vidéo est trop lourde pour passer par notre serveur : le membre autorisé reçoit une adresse valable une heure.
    const { data } = await supabase.storage.from("post-videos").createSignedUrl(`${owner}/${file}`, 3600);
    if (!data) return new Response(null, { status: 404 });
    return new Response(null, { status: 302, headers: { Location: data.signedUrl, "Cache-Control": "private, max-age=3000" } });
  }
  const { searchParams } = request.nextUrl;
  const bucket = searchParams.has("message") ? "message-media" : searchParams.has("paiement") ? "payment-proofs" : "post-media";
  const { data, error } = await supabase.storage.from(bucket).download(`${owner}/${file}`);
  if (error) return new Response(null, { status: 404 });
  // Les iPhone lisent un son par morceaux et refusent un serveur qui ne sait pas le faire.
  const range = /^bytes=(\d+)-(\d*)$/.exec(request.headers.get("range") ?? "");
  const start = range ? Number(range[1]) : 0;
  const end = Math.min(range?.[2] ? Number(range[2]) : Infinity, data.size - 1);
  if (range && start > end) return new Response(null, { status: 416, headers: { "Content-Range": `bytes */${data.size}` } });
  return new Response(range ? data.slice(start, end + 1) : data, {
    status: range ? 206 : 200,
    headers: {
      "Content-Type": TYPES[file.split(".")[1] as keyof typeof TYPES],
      "Content-Length": String(end + 1 - start),
      "Accept-Ranges": "bytes",
      ...(range && { "Content-Range": `bytes ${start}-${end}/${data.size}` }),
      "Cache-Control": "private, max-age=604800, immutable",
      "Content-Disposition": "inline",
    },
  });
}
