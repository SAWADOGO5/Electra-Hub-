import Link from "next/link";
import { SignUpForm } from "@/components/auth-forms";
import { TURNSTILE_SITE_KEY } from "@/lib/env";
import { invitationSchema } from "@/lib/validation";

export const metadata = { title: "Créer un compte" };

export default async function SignUpPage({ searchParams }: { searchParams: Promise<{ invitation?: string | string[] }> }) {
  const invitation = invitationSchema.safeParse((await searchParams).invitation);
  return (
    <>
      <h1 className="font-display text-3xl font-light">Créer votre compte</h1>
      {invitation.success && <p className="text-muted">Un membre de VELORA vous invite. Il sera prévenu quand vous publierez pour la première fois.</p>}
      <SignUpForm captcha={TURNSTILE_SITE_KEY} invitation={invitation.data} />
      <p className="text-muted">
        Déjà membre ?{" "}
        <Link href="/connexion" className="inline-block py-2.5 text-accent">
          Se connecter
        </Link>
      </p>
    </>
  );
}
