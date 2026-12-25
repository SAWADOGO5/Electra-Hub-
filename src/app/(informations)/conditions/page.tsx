import Link from "next/link";
import { ContactSection, LegalPage, LegalSection } from "@/components/legal/legal";

export const metadata = { title: "Conditions d'utilisation" };

export default function TermsPage() {
  return (
    <LegalPage title="Conditions d'utilisation" intro="En créant un compte sur VELORA, vous acceptez ces conditions. Elles disent ce que vous pouvez attendre de nous, et ce que nous attendons de vous.">
      <LegalSection title="Le service">
        <p>
          VELORA permet de publier des textes et des photos, de suivre d&apos;autres membres et d&apos;échanger avec eux. L&apos;inscription
          et l&apos;utilisation sont gratuites. Trois options sont payantes : la publicité, le badge de
          vérification et l&apos;abonnement d&apos;une boutique.
        </p>
        <p>
          Pendant la phase d&apos;essai, il peut s&apos;interrompre ou changer, et des données peuvent être perdues. Gardez une copie de ce qui
          compte pour vous.
        </p>
      </LegalSection>
      <LegalSection title="Publications sponsorisées">
        <p>
          Un membre peut demander à montrer une de ses publications à plus de monde. Elle porte alors la mention « Sponsorisé ». Chaque demande est examinée, et peut être refusée ou arrêtée, par exemple si elle est trompeuse ou contraire
          aux règles. Nous ne garantissons aucun nombre de vues.
        </p>
        <p>
          Si un prix est affiché au moment de la demande, la publicité est payante ; sinon, elle est gratuite. Vous payez au moment de la
          demande, par Mobile Money, directement auprès de votre opérateur. La publicité démarre quand nous l&apos;avons examinée et avons vérifié
          l&apos;arrivée de l&apos;argent. Si nous la refusons, nous vous renvoyons la somme reçue sur le numéro qui a payé. Si vous l&apos;arrêtez vous-même, elle n&apos;est pas remboursée automatiquement : écrivez-nous en cas
          de problème.
        </p>
        <p>
          Les jours de publicité gagnés en invitant des amis ne sont pas de l&apos;argent : ils ne se retirent pas, ne se vendent pas et ne se
          transfèrent pas. Nous pouvons refuser une publicité obtenue avec de faux comptes. Cette offre peut évoluer.
        </p>
      </LegalSection>
      <LegalSection title="Badge de vérification">
        <p>
          Le badge indique que nous avons examiné des preuves publiques sur l&apos;identité d&apos;un compte. Ce n&apos;est ni une recommandation ni une
          garantie de ses contenus ou de ses produits. Il peut être retiré, et disparaît si le nom du compte change.
        </p>
        <p>
          Il est payant, pour un an, au prix affiché au moment de la demande. Rien n&apos;est prélevé automatiquement : vous choisissez de
          renouveler ou non. Payer ne suffit pas : nous examinons d&apos;abord vos preuves. Si nous refusons, nous vous renvoyons la somme reçue sur le numéro
          qui a payé. Après un changement de nom, une nouvelle demande est gratuite jusqu&apos;à la fin de la période payée. Un badge retiré pour tromperie
          ou usurpation d&apos;identité n&apos;est pas remboursé automatiquement : écrivez-nous en cas de désaccord.
        </p>
      </LegalSection>
      <LegalSection title="Boutiques">
        <ul>
          <li>Une boutique est ouverte un mois gratuitement, une seule fois par membre. Ensuite, elle demande un abonnement d&apos;un mois ou d&apos;un an, au prix affiché au moment du choix.</li>
          <li>Vous payez par Mobile Money, directement auprès de votre opérateur. La durée achetée commence quand nous avons vérifié l&apos;arrivée de l&apos;argent, et s&apos;ajoute au temps restant. Rien n&apos;est prélevé automatiquement.</li>
          <li>Sans abonnement en cours, la boutique et ses produits sont cachés, mais gardés.</li>
          <li>Une période payée n&apos;est pas remboursée automatiquement si vous fermez la boutique ou si elle est retirée pour une infraction aux règles : écrivez-nous en cas de désaccord.</li>
        </ul>
      </LegalSection>
      <LegalSection title="Votre compte">
        <ul>
          <li>Vous devez avoir au moins 18 ans, ou l&apos;âge exigé par la loi de votre pays s&apos;il est plus élevé.</li>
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
      <LegalSection title="Actualités">
        <p>
          Les titres et les images de l&apos;onglet « Actualités » viennent de médias et sont choisis automatiquement. L&apos;image reste la propriété du média et renvoie vers son article ; un média peut nous en demander le retrait. VELORA ne les écrit pas et ne les vérifie pas.
          Chaque article s&apos;ouvre sur le site du média, qui a ses propres règles. Un média peut nous demander de ne plus afficher ses titres.
        </p>
      </LegalSection>
      <LegalSection title="Marché et avis">
        <ul>
          <li>La vente se fait directement entre l&apos;acheteur et le vendeur. VELORA n&apos;est ni vendeur ni intermédiaire de paiement, et ne reçoit pas l&apos;argent.</li>
          <li>VELORA ne contrôle pas les articles avant leur mise en ligne, ne garantit pas la vente et ne peut pas rembourser un achat.</li>
          <li>Le vendeur respecte la loi de son pays, y compris pour les impôts et les autorisations de vendre.</li>
          <li>Une commande passée dans une boutique est un accord entre l&apos;acheteur et le vendeur. Ils conviennent ensemble du paiement, de la livraison et du retour.</li>
          <li>Un devis engage la boutique qui l&apos;envoie. L&apos;accepter crée une commande, que la boutique confirme. Une demande de devis n&apos;oblige pas à acheter.</li>
          <li>Un vendeur qui revend le produit d&apos;un fournisseur reste responsable de la commande envers son client.</li>
          <li>Les avis expriment l&apos;opinion de leurs auteurs. VELORA ne vérifie pas l&apos;achat, mais peut retirer un avis contraire aux règles.</li>
        </ul>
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
          Ces conditions évolueront avec le service, notamment si d&apos;autres fonctions deviennent payants. La date de la version en
          cours est indiquée en haut de cette page.
        </p>
      </LegalSection>
      <ContactSection />
    </LegalPage>
  );
}
