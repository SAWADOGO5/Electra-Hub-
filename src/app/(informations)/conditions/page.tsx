import Link from "next/link";
import { ContactSection, LegalPage, LegalSection } from "@/components/legal/legal";

export const metadata = { title: "Conditions d'utilisation" };

export default function TermsPage() {
  return (
    <LegalPage title="Conditions d'utilisation" intro="En créant un compte sur VELORA, vous acceptez ces conditions. Elles disent ce que vous pouvez attendre de nous, et ce que nous attendons de vous.">
      <LegalSection title="Le service">
        <p>
          VELORA permet de publier des textes et des photos, de suivre d&apos;autres membres et d&apos;échanger avec eux. Le service est gratuit.
          Il ne contient aujourd&apos;hui ni publicité ni paiement.
        </p>
        <p>
          Pendant la phase d&apos;essai, il peut s&apos;interrompre ou changer, et des données peuvent être perdues. Gardez une copie de ce qui
          compte pour vous.
        </p>
      </LegalSection>
      <LegalSection title="Votre compte">
        <ul>
          <li>Vous devez avoir au moins 13 ans, ou l&apos;âge exigé par la loi de votre pays s&apos;il est plus élevé.</li>
          <li>Donnez une date de naissance exacte et n&apos;utilisez pas l&apos;identité d&apos;une autre personne.</li>
          <li>Gardez votre mot de passe pour vous. VELORA ne vous le demandera jamais par message.</li>
        </ul>
      </LegalSection>
      <LegalSection title="Vos contenus">
        <p>
          Vos textes et vos photos restent à vous. Vous nous autorisez seulement à les conserver et à les afficher aux personnes que vous avez
          choisies, le temps qu&apos;ils restent en ligne. Cette autorisation prend fin quand vous les supprimez.
        </p>
        <p>Publiez uniquement ce que vous avez le droit de publier. Vous êtes responsable de vos contenus.</p>
      </LegalSection>
      <LegalSection title="Retrait et suspension">
        <p>
          Un contenu contraire aux <Link href="/regles" className="text-accent underline underline-offset-4">règles de la communauté</Link>{" "}
          peut être retiré, et son auteur suspendu. Le motif et la durée d&apos;une suspension sont affichés à la connexion. Un membre suspendu peut
          toujours télécharger ses données et supprimer son compte.
        </p>
      </LegalSection>
      <LegalSection title="Partir">
        <p>Vous pouvez supprimer votre compte à tout moment dans Paramètres. La suppression est définitive.</p>
      </LegalSection>
      <LegalSection title="Changements">
        <p>
          Ces conditions évolueront avec le service, notamment si des publicités ou des paiements arrivent un jour. La date de la version en
          cours est indiquée en haut de cette page.
        </p>
      </LegalSection>
      <ContactSection />
    </LegalPage>
  );
}
