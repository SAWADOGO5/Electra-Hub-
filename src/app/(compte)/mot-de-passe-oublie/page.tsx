import Link from "next/link";
import { ForgotForm } from "@/components/auth-forms";
import { TURNSTILE_SITE_KEY } from "@/lib/env";

export const metadata = { title: "Mot de passe oublié" };

export default function ForgotPage() {
  return (
    <>
      <h1 className="font-display text-3xl font-light">Mot de passe oublié</h1>
      <p className="text-muted">Nous vous enverrons un lien pour en choisir un nouveau.</p>
      <ForgotForm captcha={TURNSTILE_SITE_KEY} />
      <Link href="/connexion" className="inline-block py-2.5 text-accent">
        Retour à la connexion
      </Link>
    </>
  );
}
