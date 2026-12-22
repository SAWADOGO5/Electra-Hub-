"use server";

import { revalidatePath } from "next/cache";
import { friendlyError } from "@/lib/errors";
import { readablePhone, toInternational } from "@/lib/phone";
import { requireMember } from "@/lib/session";
import { createClient } from "@/lib/supabase/server";
import type { ActionState, Person } from "@/lib/types";
import { phoneSchema } from "@/lib/validation";

const WRONG = "Vérifiez le numéro. S'il est d'un autre pays, commencez par + et l'indicatif, par exemple +225.";

/** « wa » : le numéro sans le +, pour ouvrir WhatsApp. */
export type PhoneSearch = ActionState & { people?: Person[]; number?: string; wa?: string };

export async function findByPhone(input: string): Promise<PhoneSearch> {
  const me = await requireMember();
  const typed = phoneSchema.safeParse(input);
  const phone = typed.success ? toInternational(typed.data, me.country) : null;
  if (!phone) return { ok: false, message: WRONG };
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("find_by_phone", { p_phone: phone });
  if (error) return { ok: false, message: friendlyError(error) };
  return { ok: true, people: data as Person[], number: readablePhone(phone), wa: phone.slice(1) };
}

/** Vide = retirer mon numéro. */
export async function savePhone(input: string): Promise<ActionState> {
  const me = await requireMember();
  const typed = phoneSchema.safeParse(input);
  const phone = typed.success && typed.data ? toInternational(typed.data, me.country) : null;
  if (!phone && (!typed.success || typed.data)) return { ok: false, message: WRONG };
  const supabase = await createClient();
  const { error } = await supabase.rpc("set_phone", { p_phone: phone });
  if (error) return { ok: false, message: friendlyError(error) };
  revalidatePath("/numero");
  return { ok: true, message: phone ? "Numéro enregistré." : "Numéro retiré : plus personne ne peut vous trouver avec." };
}
