import Link from "next/link";
import { ContactButtons } from "@/components/help/contact";
import { LegalPage, LegalSection } from "@/components/legal/legal";
import { buttonClass } from "@/components/ui/button-class";

export const metadata = { title: "Supprimer mon compte" };

// Exigée par Google Play : doit rester lisible sans compte et décrire ce que fait vraiment delete_my_account.
export default function DeleteAccountPage() {
  return (
    <LegalPage title="Supprimer mon compte VELORA" intro="Vous pouvez effacer votre compte VELORA et vos données à tout moment, sans installer l'application.">
      <LegalSection title="Le faire vous-même">
        <ol className="list-decimal space-y-2 pl-5">
          <li>Connectez-vous et ouvrez Paramètres avec le bouton ci-dessous.</li>
          <li>Pour garder une copie, touchez d&apos;abord « Compte et sécurité », puis « Télécharger mes données ».</li>
          <li>Tout en bas de Paramètres, touchez « Supprimer mon compte », deux fois.</li>
          <li>Écrivez votre mot de passe, puis touchez « Supprimer définitivement ».</li>
        </ol>
        <Link href="/parametres" className={buttonClass("line")}>
          Ouvrir Paramètres
        </Link>
        <p>L&apos;effacement est immédiat et impossible à annuler.</p>
      </LegalSection>
      <LegalSection title="Vous ne pouvez plus vous connecter ?">
        <p>
          Essayez d&apos;abord{" "}
          <Link href="/mot-de-passe-oublie" className="text-accent underline underline-offset-4">
            Mot de passe oublié
          </Link>
          . Sinon, demandez-nous la suppression. Nous vérifierons que le compte est bien à vous, sans jamais demander votre mot de passe.
        </p>
        <ContactButtons />
      </LegalSection>
      <LegalSection title="Ce qui est effacé">
        <ul>
          <li>votre adresse e-mail, votre mot de passe, votre date de naissance et votre numéro ;</li>
          <li>votre profil, vos photos, vos publications, vos commentaires et vos réactions ;</li>
          <li>vos conversations, pour les deux personnes, et vos messages dans les groupes ;</li>
          <li>vos annonces du Marché, votre boutique, vos commandes, vos demandes de devis, vos devis, les avis écrits et reçus ;</li>
          <li>les décisions de modération vous concernant.</li>
        </ul>
      </LegalSection>
      <LegalSection title="Ce qui est gardé">
        <ul>
          <li>La trace d&apos;un paiement (montant, opérateur, numéro de transaction, date), pour la comptabilité, sans votre nom.</li>
          <li>Les journaux techniques de nos hébergeurs, quelque temps, selon leurs propres règles.</li>
        </ul>
        <p>
          Vous pouvez aussi supprimer seulement une publication, une photo, un message ou une annonce, sans supprimer votre compte. Plus de détails dans{" "}
          <Link href="/confidentialite" className="text-accent underline underline-offset-4">
            Confidentialité
          </Link>
          .
        </p>
      </LegalSection>
    </LegalPage>
  );
}
