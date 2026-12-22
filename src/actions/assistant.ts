"use server";

import { answer } from "@/lib/assistant";
import { friendlyError } from "@/lib/errors";
import { requireMember } from "@/lib/session";
import { createClient } from "@/lib/supabase/server";
import type { ActionState } from "@/lib/types";
import { assistantSchema } from "@/lib/validation";

/** Rien n'est enregistré : la conversation reste dans la page du membre. */
export async function askAssistant(input: unknown): Promise<ActionState> {
  await requireMember();
  const parsed = assistantSchema.safeParse(input);
  if (!parsed.success) return { ok: false, message: "Écrivez une question de 500 caractères au maximum." };
  const supabase = await createClient();
  const { error } = await supabase.rpc("use_assistant");
  if (error) return { ok: false, message: friendlyError(error) };
  const text = await answer(parsed.data);
  return text ? { ok: true, message: text } : { ok: false, message: "L'assistant ne répond pas pour le moment. Réessayez, ou contactez-nous ci-dessous." };
}
