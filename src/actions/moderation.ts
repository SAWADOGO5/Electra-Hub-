"use server";

import { revalidatePath } from "next/cache";
import { friendlyError } from "@/lib/errors";
import { requireMember } from "@/lib/session";
import { createClient } from "@/lib/supabase/server";
import type { ActionState } from "@/lib/types";
import { moderationSchema } from "@/lib/validation";

/** La base vérifie elle-même le rôle du membre (fonction « moderate »). */
export async function moderate(input: unknown): Promise<ActionState> {
  await requireMember();
  const parsed = moderationSchema.safeParse(input);
  if (!parsed.success) return { ok: false, message: friendlyError(null) };
  const { kind, id, action, reason, days } = parsed.data;
  const supabase = await createClient();
  const { error } = await supabase.rpc("moderate", { p_kind: kind, p_id: id, p_action: action, p_reason: reason, p_days: days });
  if (error) return { ok: false, message: friendlyError(error) };
  revalidatePath("/", "layout");
  return { ok: true };
}
