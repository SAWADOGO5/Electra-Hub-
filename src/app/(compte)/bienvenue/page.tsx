import { redirect } from "next/navigation";
import { SignOutForm } from "@/components/notifications/push";
import { OnboardingForm } from "@/components/auth-forms";
import { countries, LANGUAGES } from "@/lib/locale";
import { getUserId } from "@/lib/session";
import { createClient } from "@/lib/supabase/server";

export const metadata = { title: "Bienvenue" };

export default async function WelcomePage() {
  const id = await getUserId();
  if (!id) redirect("/connexion");
  const supabase = await createClient();
  const { data } = await supabase.from("profiles").select("username").eq("id", id).maybeSingle();
  if (data?.username) redirect("/fil");
  return (
    <>
      <div className="space-y-2">
        <h1 className="font-display text-3xl font-light">Bienvenue sur VELORA</h1>
        <p className="text-muted">Présentez-vous pour ouvrir votre espace.</p>
      </div>
      <OnboardingForm countries={countries()} languages={LANGUAGES} />
      <SignOutForm>
        <button className="min-h-11 text-sm text-muted underline underline-offset-4">Se déconnecter</button>
      </SignOutForm>
    </>
  );
}
