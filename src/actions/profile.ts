"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { isBreached } from "@/lib/breached";
import { friendlyError } from "@/lib/errors";
import { getUserId, requireMember } from "@/lib/session";
import { rememberDisplay } from "@/lib/settings";
import { createClient } from "@/lib/supabase/server";
import type { ActionState, Settings } from "@/lib/types";
import { captchaToken, fieldErrors, invitationSchema, onboardingSchema, passwordSchema, profileSchema, settingsSchema } from "@/lib/validation";

async function savePrivate(choice: Partial<Settings>) {
  const id = await getUserId();
  const supabase = await createClient();
  return supabase.from("profile_private").update(choice).eq("user_id", id ?? "").select("user_id");
}

const usernameTaken = { ok: false, fields: { username: "Ce nom d'utilisateur est déjà pris." } };

export async function completeProfile(_: ActionState, form: FormData): Promise<ActionState> {
  if (!(await getUserId())) redirect("/connexion");
  const parsed = onboardingSchema.safeParse(Object.fromEntries(form));
  if (!parsed.success) return { ok: false, fields: fieldErrors(parsed.error) };
  const p = parsed.data;
  const supabase = await createClient();
  const { error } = await supabase.rpc("complete_profile", {
    p_username: p.username,
    p_display_name: p.display_name,
    p_birth_date: p.birth_date,
    p_country: p.country,
    p_language: p.language,
  });
  if (error?.code === "23505") return usernameTaken;
  if (error) return { ok: false, message: friendlyError(error) };
  // Case facultative : sans elle, ou en cas d'échec, l'accord reste « non ».
  if (form.get("ads_by_country") === "on") await savePrivate({ ads_by_country: true });
  // Parrainage : un code inconnu ou refusé ne doit jamais bloquer l'inscription.
  const { data: auth } = await supabase.auth.getUser();
  const invitation = invitationSchema.safeParse(auth.user?.user_metadata.invitation);
  if (invitation.success) await supabase.rpc("accept_invitation", { p_code: invitation.data });
  // Indispensable : le navigateur a mémorisé « /fil renvoie vers /bienvenue ».
  // Sans cette ligne, il tournerait en boucle entre les deux pages.
  revalidatePath("/", "layout");
  redirect("/fil");
}

export async function updateProfile(_: ActionState, form: FormData): Promise<ActionState> {
  const me = await requireMember();
  const parsed = profileSchema.safeParse(Object.fromEntries(form));
  if (!parsed.success) return { ok: false, fields: fieldErrors(parsed.error) };
  const supabase = await createClient();
  const { error } = await supabase.from("profiles").update(parsed.data).eq("id", me.id);
  if (error?.code === "23505") return usernameTaken;
  if (error) return { ok: false, message: friendlyError(error) };
  revalidatePath("/", "layout");
  return { ok: true, message: "Profil enregistré." };
}

/** Remplace l'avatar ou la couverture par un fichier déjà envoyé, puis efface l'ancien. */
export async function setProfileImage(kind: "avatar" | "cover", path: string): Promise<ActionState> {
  const me = await requireMember();
  if ((kind !== "avatar" && kind !== "cover") || typeof path !== "string" || !path.startsWith(`${me.id}/`)) {
    return { ok: false, message: friendlyError({ code: "42501" }) };
  }
  const supabase = await createClient();
  const column = kind === "avatar" ? "avatar_path" : "cover_path";
  const { error } = await supabase.from("profiles").update({ [column]: path }).eq("id", me.id);
  if (error) return { ok: false, message: friendlyError(error) };
  const old = me[column];
  if (old) await supabase.storage.from("profile-images").remove([old]);
  revalidatePath("/", "layout");
  return { ok: true, message: "Photo mise à jour." };
}

export async function setPrivacy(isPrivate: boolean): Promise<ActionState> {
  const me = await requireMember();
  const supabase = await createClient();
  const { error } = await supabase.from("profiles").update({ is_private: isPrivate === true }).eq("id", me.id);
  if (error) return { ok: false, message: friendlyError(error) };
  revalidatePath("/", "layout");
  return { ok: true };
}

/** Enregistre un réglage dans la base ; il suit le membre sur tous ses appareils. */
export async function saveSettings(input: unknown): Promise<ActionState> {
  const me = await requireMember();
  const parsed = settingsSchema.safeParse(input);
  if (!parsed.success || !Object.keys(parsed.data).length) return { ok: false, message: friendlyError(null) };
  const { data, error } = await savePrivate(parsed.data as Partial<Settings>);
  if (error || !data.length) return { ok: false, message: friendlyError(error) };
  await rememberDisplay(me.id);
  revalidatePath("/", "layout");
  return { ok: true };
}

/** Sans identifiant : tous les appareils, sauf celui-ci. */
export async function disconnectDevice(id: string | null): Promise<ActionState> {
  await requireMember();
  if (id !== null && !z.uuid().safeParse(id).success) return { ok: false, message: friendlyError(null) };
  const supabase = await createClient();
  const { error } = await supabase.rpc("disconnect_device", id === null ? {} : { p_id: id });
  if (error) return { ok: false, message: friendlyError(error) };
  revalidatePath("/parametres/compte");
  return { ok: true, message: "C'est fait. L'accès se coupe tout de suite ou, au plus tard, dans une heure." };
}

/** On redemande le mot de passe : un téléphone laissé ouvert ne suffit pas. */
async function checkPassword(form: FormData): Promise<ActionState> {
  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user?.email) redirect("/connexion");
  const { error } = await supabase.auth.signInWithPassword({ email: auth.user.email, password: String(form.get("password") ?? ""), options: captchaToken(form) });
  if (!error) return { ok: true };
  if (error.code === "invalid_credentials") return { ok: false, fields: { password: "Mot de passe incorrect." } };
  return { ok: false, message: friendlyError(error) };
}

export async function changePassword(_: ActionState, form: FormData): Promise<ActionState> {
  await requireMember();
  const next = passwordSchema.safeParse(form.get("new_password"));
  if (!next.success) return { ok: false, fields: { new_password: next.error.issues[0]!.message } };
  if (await isBreached(next.data)) return { ok: false, fields: { new_password: friendlyError({ message: "breached_password" }) } };
  const check = await checkPassword(form);
  if (!check.ok) return check;
  const supabase = await createClient();
  const { error } = await supabase.auth.updateUser({ password: next.data });
  if (error) return { ok: false, message: friendlyError(error) };
  await supabase.auth.signOut({ scope: "others" });
  revalidatePath("/parametres/compte");
  return { ok: true, message: "Mot de passe changé. Vos autres appareils sont déconnectés." };
}

/** Suppression définitive : fichiers d'abord, puis compte et données en cascade. */
export async function deleteAccount(_: ActionState, form: FormData): Promise<ActionState> {
  const id = await getUserId();
  if (!id) redirect("/connexion");
  const supabase = await createClient();
  const check = await checkPassword(form);
  if (!check.ok) return check;

  for (const bucket of ["profile-images", "post-media", "post-videos", "message-media"]) {
    for (;;) {
      const { data: files, error } = await supabase.storage.from(bucket).list(id, { limit: 100 });
      if (error) return { ok: false, message: friendlyError(error) };
      if (!files.length) break;
      const removed = await supabase.storage.from(bucket).remove(files.map((f) => `${id}/${f.name}`));
      if (removed.error || !removed.data.length) return { ok: false, message: friendlyError(null) };
    }
  }
  const { error } = await supabase.rpc("delete_my_account");
  if (error) return { ok: false, message: friendlyError(error) };
  await supabase.auth.signOut({ scope: "local" });
  redirect("/?compte=supprime");
}
