"use server";

import { redirect } from "next/navigation";
import { SITE_URL } from "@/lib/env";
import { friendlyError } from "@/lib/errors";
import { isBreached } from "@/lib/breached";
import { rememberDisplay } from "@/lib/settings";
import { createClient } from "@/lib/supabase/server";
import type { ActionState } from "@/lib/types";
import { emailSchema, fieldErrors, invitationSchema, passwordSchema, safePath, signupSchema, captchaToken } from "@/lib/validation";

export async function signUp(_: ActionState, form: FormData): Promise<ActionState> {
  const parsed = signupSchema.safeParse(Object.fromEntries(form));
  if (!parsed.success) return { ok: false, fields: fieldErrors(parsed.error) };
  if (await isBreached(parsed.data.password)) return { ok: false, fields: { password: friendlyError({ message: "breached_password" }) } };
  // Gardé avec le compte : le lien de l'e-mail peut s'ouvrir dans un autre navigateur.
  const invitation = invitationSchema.safeParse(form.get("invitation"));
  const supabase = await createClient();
  const { data, error } = await supabase.auth.signUp({
    ...parsed.data,
    options: { ...captchaToken(form), emailRedirectTo: `${SITE_URL}/auth/confirm?next=/bienvenue`, ...(invitation.success && { data: { invitation: invitation.data } }) },
  });
  if (error && error.code !== "user_already_exists") return { ok: false, message: friendlyError(error) };
  if (data.session) redirect("/bienvenue");
  // Même réponse si le compte existe déjà : on ne révèle pas qui est inscrit.
  return { ok: true, message: parsed.data.email };
}

export async function signIn(_: ActionState, form: FormData): Promise<ActionState> {
  const email = emailSchema.safeParse(form.get("email"));
  const password = String(form.get("password") ?? "");
  if (!email.success || !password) return { ok: false, message: "Indiquez votre adresse e-mail et votre mot de passe." };
  const supabase = await createClient();
  const { data, error } = await supabase.auth.signInWithPassword({ email: email.data, password, options: captchaToken(form) });
  if (error) return { ok: false, message: friendlyError(error) };
  await rememberDisplay(data.user.id);
  redirect(safePath(form.get("suite")));
}

export async function signOut() {
  const supabase = await createClient();
  await supabase.auth.signOut({ scope: "local" });
  redirect("/connexion");
}

export async function requestPasswordReset(_: ActionState, form: FormData): Promise<ActionState> {
  const email = emailSchema.safeParse(form.get("email"));
  if (!email.success) return { ok: false, fields: { email: "Adresse e-mail invalide." } };
  const supabase = await createClient();
  const { error } = await supabase.auth.resetPasswordForEmail(email.data, {
    ...captchaToken(form),
    redirectTo: `${SITE_URL}/auth/confirm?next=/nouveau-mot-de-passe`,
  });
  if (error) return { ok: false, message: friendlyError(error) };
  return { ok: true, message: email.data };
}

export async function updatePassword(_: ActionState, form: FormData): Promise<ActionState> {
  const parsed = passwordSchema.safeParse(form.get("password"));
  if (!parsed.success) return { ok: false, fields: { password: parsed.error.issues[0]!.message } };
  if (await isBreached(parsed.data)) return { ok: false, fields: { password: friendlyError({ message: "breached_password" }) } };
  const supabase = await createClient();
  const { error } = await supabase.auth.updateUser({ password: parsed.data });
  if (error) return { ok: false, message: friendlyError(error) };
  // Ferme les autres sessions et coupe leurs notifications ; cet appareil se réinscrit en ouvrant /fil.
  await supabase.rpc("remove_push_subscription");
  await supabase.auth.signOut({ scope: "others" });
  redirect("/fil");
}
