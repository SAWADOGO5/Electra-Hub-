"use server";

import { z } from "zod";
import { requireMember } from "@/lib/session";
import { createClient } from "@/lib/supabase/server";
import type { PostStats } from "@/lib/types";

/** Réservé à l'auteur : la base ne renvoie rien aux autres. */
export async function loadPostStats(id: string): Promise<PostStats | null> {
  await requireMember();
  if (!z.uuid().safeParse(id).success) return null;
  const { data } = await (await createClient()).rpc("post_stats", { p_id: id });
  return data as PostStats | null;
}
