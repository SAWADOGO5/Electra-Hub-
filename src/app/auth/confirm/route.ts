import type { EmailOtpType } from "@supabase/supabase-js";
import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { safePath } from "@/lib/validation";

/**
 * Arrivée depuis un lien reçu par e-mail. Deux formes possibles :
 *  - « token_hash » : modèles d'e-mail VELORA, marche depuis n'importe quel appareil ;
 *  - « code » : modèles par défaut de Supabase, marche dans le navigateur d'origine.
 */
export async function GET(request: NextRequest) {
  const params = request.nextUrl.searchParams;
  const next = safePath(params.get("next"));
  const supabase = await createClient();
  const code = params.get("code");
  const tokenHash = params.get("token_hash");
  const type = params.get("type") as EmailOtpType | null;

  let ok = false;
  if (tokenHash && type) ok = !(await supabase.auth.verifyOtp({ token_hash: tokenHash, type })).error;
  else if (code) ok = !(await supabase.auth.exchangeCodeForSession(code)).error;

  if (ok) return NextResponse.redirect(new URL(next, request.url));
  // Avec un « code », Supabase a déjà validé l'adresse : il suffit de se connecter.
  const reason = code && next !== "/nouveau-mot-de-passe" ? "confirme" : "lien";
  return NextResponse.redirect(new URL(`/connexion?info=${reason}`, request.url));
}
