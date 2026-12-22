import type { NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";

/**
 * Sert une photo de publication, ou de message (« ?message »), si le membre a le droit de la voir (la décision
 * est prise par la RLS du Storage). Une adresse fixe permet au téléphone de
 * garder la photo en mémoire et de ne pas la retélécharger.
 */
export async function GET(request: NextRequest, { params }: { params: Promise<{ owner: string; file: string }> }) {
  const { owner, file } = await params;
  if (!/^[0-9a-f-]{36}$/.test(owner) || !/^[0-9a-f-]{36}\.(webp|jpg)$/.test(file)) return new Response(null, { status: 404 });
  const supabase = await createClient();
  const { data, error } = await supabase.storage.from(request.nextUrl.searchParams.has("message") ? "message-media" : "post-media").download(`${owner}/${file}`);
  if (error) return new Response(null, { status: 404 });
  return new Response(data.stream(), {
    headers: {
      "Content-Type": file.endsWith(".webp") ? "image/webp" : "image/jpeg",
      "Content-Length": String(data.size),
      "Cache-Control": "private, max-age=604800, immutable",
      "Content-Disposition": "inline",
    },
  });
}
