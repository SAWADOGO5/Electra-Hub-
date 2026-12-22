import Link from "next/link";
import { SignUpForm } from "@/components/auth-forms";

export const metadata = { title: "Créer un compte" };

export default function SignUpPage() {
  return (
    <>
      <h1 className="font-display text-3xl font-light">Créer votre compte</h1>
      <SignUpForm />
      <p className="text-muted">
        Déjà membre ?{" "}
        <Link href="/connexion" className="inline-block py-2.5 text-accent">
          Se connecter
        </Link>
      </p>
    </>
  );
}
