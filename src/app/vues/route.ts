import { z } from "zod";
import { createClient } from "@/lib/supabase/server";

const ids = z.array(z.uuid()).min(1).max(50);

/** Reçoit les publications affichées. La base vérifie la session et le droit de les voir. */
export async function POST(request: Request) {
  const parsed = ids.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return new Response(null, { status: 400 });
  const { error } = await (await createClient()).rpc("record_post_views", { p_ids: parsed.data });
  if (error) console.error("Vues non comptées", error.code);
  return new Response(null, { status: 204 });
}
