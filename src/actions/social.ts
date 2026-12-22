"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { friendlyError } from "@/lib/errors";
import { requireMember } from "@/lib/session";
import { createClient } from "@/lib/supabase/server";
import type { ActionState } from "@/lib/types";
import { reportSchema } from "@/lib/validation";

type Relation = "follow" | "unfollow" | "accept" | "decline" | "block" | "unblock";

/** Toutes les actions entre deux membres passent par ici. */
export async function relate(action: Relation, personId: string): Promise<ActionState> {
  const me = await requireMember();
  if (!z.uuid().safeParse(personId).success) return { ok: false, message: friendlyError(null) };
  const supabase = await createClient();
  const follows = () => supabase.from("follows");
  const run = async () => {
    switch (action) {
      case "follow":
        return follows().insert({ follower_id: me.id, following_id: personId });
      case "unfollow":
        return follows().delete().match({ follower_id: me.id, following_id: personId });
      case "accept":
        return follows().update({ status: "accepted" }).match({ follower_id: personId, following_id: me.id });
      case "decline":
        return follows().delete().match({ follower_id: personId, following_id: me.id });
      case "block":
        return supabase.from("blocks").insert({ blocker_id: me.id, blocked_id: personId });
      case "unblock":
        return supabase.from("blocks").delete().match({ blocker_id: me.id, blocked_id: personId });
      default:
        return { error: { message: "" } };
    }
  };
  const { error } = await run();
  // 23505 : déjà abonné ou déjà bloqué (double appui), le résultat voulu est atteint.
  if (error && !("code" in error && error.code === "23505")) return { ok: false, message: friendlyError(error) };
  revalidatePath("/", "layout");
  return { ok: true };
}

export async function report(input: unknown): Promise<ActionState> {
  const me = await requireMember();
  const parsed = reportSchema.safeParse(input);
  if (!parsed.success) return { ok: false, message: "Choisissez un motif." };
  const { target, id, reason } = parsed.data;
  const supabase = await createClient();
  const { error } = await supabase.from("reports").insert({ reporter_id: me.id, [target]: id, reason });
  if (error?.code === "23505") return { ok: true, message: "Vous l'aviez déjà signalé." };
  if (error) return { ok: false, message: friendlyError(error) };
  return { ok: true, message: "Signalement enregistré." };
}
