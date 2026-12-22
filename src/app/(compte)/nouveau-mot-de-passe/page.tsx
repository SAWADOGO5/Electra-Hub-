import { NewPasswordForm } from "@/components/auth-forms";

export const metadata = { title: "Nouveau mot de passe" };

export default function NewPasswordPage() {
  return (
    <>
      <h1 className="font-display text-3xl font-light">Choisir un nouveau mot de passe</h1>
      <NewPasswordForm />
    </>
  );
}
