import { TURNSTILE_SITE_KEY } from "@/lib/env";
import { redirect } from "next/navigation";
import { SignOutForm } from "@/components/notifications/push";
import { DeleteAccountForm } from "@/components/profile/settings-forms";
import { SubmitButton } from "@/components/ui/button";
import { buttonClass } from "@/components/ui/button-class";
import { REASONS, suspensionEnd } from "@/lib/moderation";
import { requireAccount } from "@/lib/session";

export const metadata = { title: "Compte suspendu" };

export default async function SuspendedPage() {
  const { suspension } = await requireAccount();
  if (!suspension) redirect("/fil");
  return (
    <>
      <div className="space-y-3">
        <h1 className="font-display text-3xl font-light">Compte suspendu</h1>
        <p>
          Votre compte est suspendu {suspensionEnd(suspension.until)}. Motif : {REASONS[suspension.reason].toLowerCase()}.
        </p>
        <p className="text-muted">
          Pendant ce temps, votre profil et vos publications sont masqués et vous ne pouvez rien publier. Vos données restent à vous.
        </p>
      </div>
      <div className="flex flex-wrap gap-3">
        <a href="/export" download className={buttonClass("line")}>
          Télécharger mes données
        </a>
        <SignOutForm>
          <SubmitButton variant="line">Se déconnecter</SubmitButton>
        </SignOutForm>
      </div>
      <DeleteAccountForm captcha={TURNSTILE_SITE_KEY} />
    </>
  );
}
