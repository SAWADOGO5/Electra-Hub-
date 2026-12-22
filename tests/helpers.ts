import { randomUUID } from "node:crypto";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";

/**
 * Outils communs aux tests. Ils créent des comptes jetables : ils refusent donc
 * de tourner ailleurs que sur un Supabase LOCAL (jamais sur la vraie base).
 */
const url = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "http://127.0.0.1:54321";
const publishableKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? "";
const serviceKey = process.env.TEST_SUPABASE_SECRET_KEY ?? "";

if (!["127.0.0.1", "localhost"].includes(new URL(url).hostname)) {
  throw new Error("Les tests ne doivent être lancés que sur un Supabase local.");
}

const options = { auth: { persistSession: false, autoRefreshToken: false } };
export const admin = createClient(url, serviceKey, options);
export const visitor = () => createClient(url, publishableKey, options);

export const ASSISTANT_PORT = 54999;
export const PASSWORD = "Test-velora-2026";
export type Member = { id: string; username: string; email: string; db: SupabaseClient };

/** Crée un compte confirmé et connecté, avec ou sans profil complété. */
export async function createMember(name: string, { complete = true } = {}): Promise<Member> {
  const suffix = randomUUID().slice(0, 8);
  const email = `${name}.${suffix}@velora.test`;
  const username = `${name}_${suffix}`;
  const created = await admin.auth.admin.createUser({ email, password: PASSWORD, email_confirm: true });
  if (created.error) throw created.error;
  const db = visitor();
  const signedIn = await db.auth.signInWithPassword({ email, password: PASSWORD });
  if (signedIn.error) throw signedIn.error;
  if (complete) {
    const { error } = await db.rpc("complete_profile", {
      p_username: username,
      p_display_name: `${name} Test`,
      p_birth_date: "1995-05-20",
      p_country: "BF",
      p_language: "fr",
    });
    if (error) throw error;
  }
  return { id: created.data.user.id, username, email, db };
}

export async function createPost(member: Member, body: string, visibility = "public", media: unknown[] = []) {
  const { data, error } = await member.db.rpc("create_post", {
    p_body: body,
    p_visibility: visibility,
    p_media: media,
  });
  if (error) throw error;
  return data as string;
}
