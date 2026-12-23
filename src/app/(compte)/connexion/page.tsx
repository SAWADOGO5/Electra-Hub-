import Link from "next/link";
import { SignInForm } from "@/components/auth-forms";
import { Notice } from "@/components/ui/field";
import { TURNSTILE_SITE_KEY } from "@/lib/env";
import { safePath } from "@/lib/validation";

export const metadata = { title: "Connexion" };

export default async function SignInPage({ searchParams }: { searchParams: Promise<{ suite?: string; info?: string }> }) {
  const { suite, info } = await searchParams;
  return (
    <>
      <h1 className="font-display text-3xl font-light">Bon retour</h1>
      {info === "confirme" && <Notice tone="success">Votre adresse est confirmée. Connectez-vous pour continuer.</Notice>}
      {info === "lien" && <Notice>Ce lien a expiré ou a déjà servi. Demandez-en un nouveau.</Notice>}
      <SignInForm captcha={TURNSTILE_SITE_KEY} next={safePath(suite)} />
      <div className="flex flex-wrap justify-between gap-x-6 text-accent">
        <Link href="/inscription" className="py-2.5">
          Créer un compte
        </Link>
        <Link href="/mot-de-passe-oublie" className="py-2.5">
          Mot de passe oublié
        </Link>
      </div>
    </>
  );
}
