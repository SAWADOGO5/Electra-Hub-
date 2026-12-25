import Link from "next/link";
import { ContactSection, LegalPage, LegalSection } from "@/components/legal/legal";
import { TURNSTILE_SITE_KEY } from "@/lib/env";

export const metadata = { title: "Confidentialité" };

// Ce texte décrit le fonctionnement réel : le mettre à jour avec toute nouvelle donnée ou tout nouveau service.
export default function PrivacyPage() {
  return (
    <LegalPage title="Confidentialité" intro="Voici ce que VELORA conserve sur vous, pourquoi, et comment reprendre vos données. Nous ne vendons aucune donnée.">
      <LegalSection title="Ce que nous conservons">
        <ul>
          <li>
            <strong>Pour votre compte :</strong> adresse e-mail, mot de passe (sous une forme illisible, même pour nous) et date de naissance,
            pour vérifier l&apos;âge minimum de 18 ans.
          </li>
          <li>
            <strong>Pour votre profil :</strong> nom, nom d&apos;utilisateur, pays, langue, présentation et photos.
          </li>
          <li>
            <strong>Votre activité :</strong> publications, réels, stories, commentaires écrits et vocaux, réactions, abonnements,
            enregistrements, partages, notifications, messages privés, blocages, signalements et invitations.
          </li>
          <li>
            <strong>Vos réglages :</strong> thème, taille du texte, sons, économiseur de données, choix des notifications et choix par défaut de vos
            publications, pour les retrouver sur tous vos appareils.
          </li>
          <li>
            <strong>Pour la sécurité :</strong> décisions de modération vous concernant, compteurs contre les abus, et données techniques de
            connexion comme l&apos;adresse IP et le type d&apos;appareil.
          </li>
        </ul>
        <p>
          Vos photos sont réduites dans votre téléphone avant l&apos;envoi, ce qui efface les informations cachées qu&apos;elles contiennent, dont
          le lieu de prise de vue. Vos vidéos sont aussi préparées dans votre téléphone, et ces informations cachées sont retirées.
        </p>
      </LegalSection>
      <LegalSection title="Qui peut voir quoi">
        <ul>
          <li>Votre adresse e-mail et votre date de naissance ne sont jamais montrées aux autres membres.</li>
          <li>Votre profil est visible par les membres connectés, sauf ceux que vous bloquez : nom, photos, présentation, langue, pays et pages que vous gérez.</li>
          <li>Chaque publication est visible par les personnes que vous choisissez : tout le monde, vos abonnés, ou vous seul.</li>
          <li>
            Quand quelqu&apos;un partage votre publication, elle reste liée à la vôtre : si vous la rendez privée, la placez dans la corbeille ou la
            supprimez, elle disparaît aussi du partage. Vous êtes prévenu des partages publics.
          </li>
          <li>
            Si vous modifiez le texte ou les photos d&apos;une publication, la mention « Modifiée » s&apos;affiche. L&apos;ancien texte et les photos
            retirées ne sont pas conservés.
          </li>
          <li>
            Une publication placée dans la corbeille n&apos;est visible que par vous. Elle est effacée avec ses photos après 30 jours, ou tout de suite si vous le demandez.
          </li>
          <li>
            Une story est visible 24 heures par les personnes que vous choisissez, puis effacée avec sa photo la nuit suivante. Si elle est
            signalée, elle est gardée, cachée, jusqu&apos;à la décision de l&apos;équipe.
          </li>
          <li>Quand vous regardez la story d&apos;un membre, il voit votre nom dans la liste des personnes qui l&apos;ont vue.</li>
          <li>Un commentaire vocal s&apos;écoute par les personnes qui peuvent voir la publication. Le micro s&apos;ouvre seulement quand vous touchez son bouton.</li>
          <li>Vous seul voyez la liste des appareils où votre compte est ouvert : navigateur, système et dernière activité.</li>
          <li>Votre photo de profil et votre couverture peuvent être ouvertes par toute personne qui possède leur adresse exacte.</li>
          <li>
            Votre langue, votre pays et, si vous les ajoutez, vos compétences, vos services et vos liens sont visibles par tous les membres
            connectés, même si votre compte est privé. N&apos;y écrivez rien de confidentiel.
          </li>
          <li>Vous seul voyez vos enregistrements et vos notifications.</li>
          <li>
            Nous retenons quelles publications se sont affichées sur votre écran, pour compter chaque personne une seule fois. L&apos;auteur voit
            seulement des nombres : vues, réactions, commentaires, partages et enregistrements. Il ne voit pas la liste des personnes qui ont vu ou
            enregistré sa publication.
          </li>
          <li>
            La page de modération montre seulement les contenus signalés, par un membre ou automatiquement : une publication, un commentaire ou une
            présentation qui semble vendre un produit interdit est signalé tout seul. Les messages privés ne sont jamais analysés. Elle n&apos;indique pas qui les a signalés.
          </li>
          <li>
            La personne qui administre la base de données peut techniquement y accéder. Les contenus ne sont pas chiffrés de bout en bout.
          </li>
        </ul>
      </LegalSection>
      <LegalSection title="Pages">
        <ul>
          <li>Une page et ses publications sont visibles par tous les membres connectés, même si votre compte est privé.</li>
          <li>Votre nom d&apos;utilisateur s&apos;affiche sur la page : « Gérée par ». Vos commentaires restent signés de votre profil.</li>
          <li>La page affiche le nombre de ses abonnés, jamais leurs noms. Son propriétaire ne reçoit pas cette liste.</li>
          <li>Supprimer une page efface ses publications. Supprimer votre compte efface vos pages.</li>
        </ul>
      </LegalSection>
      <LegalSection title="Messages privés">
        <ul>
          <li>Les autres membres ne peuvent pas lire vos conversations. Seule la personne à qui vous écrivez voit vos messages, vos photos et vos messages vocaux.</li>
          <li>
            Ils ne sont pas chiffrés de bout en bout : la personne qui administre la base de données peut techniquement y accéder. N&apos;écrivez
            pas de mot de passe ni de code secret.
          </li>
          <li>Si une personne signale votre message, l&apos;équipe de modération voit ce message, et non le reste de la conversation.</li>
          <li>Votre correspondant voit la mention « Lu » quand vous avez ouvert son message. Une demande que vous n&apos;avez pas acceptée ne la montre pas.</li>
          <li>Le micro s&apos;ouvre seulement quand vous touchez son bouton, et se coupe dès la fin de l&apos;enregistrement. Rien n&apos;est envoyé avant votre accord.</li>
          <li>Supprimer un message l&apos;efface pour vous deux. Votre correspondant a pu le lire ou en garder une copie avant.</li>
          <li>Si vous supprimez votre compte, vos conversations sont effacées pour les deux personnes.</li>
        </ul>
      </LegalSection>
      <LegalSection title="Groupes de discussion">
        <ul>
          <li>Tous les membres d&apos;un groupe voient votre nom, votre photo et ce que vous y envoyez. Vous voyez les messages envoyés après votre arrivée.</li>
          <li>Seules les personnes que vous suivez, ou avec qui vous discutez déjà, peuvent vous ajouter. Vous pouvez quitter un groupe à tout moment.</li>
          <li>Le nom, la photo et la description d&apos;un groupe sont visibles par toute personne qui reçoit son lien.</li>
          <li>Quand vous quittez un groupe, vos messages y restent. Supprimer votre compte les efface.</li>
        </ul>
      </LegalSection>
      <LegalSection title="Numéro de téléphone">
        <ul>
          <li>Il est facultatif et réservé aux adultes. Il sert seulement à vous faire trouver par un membre qui le connaît déjà en entier.</li>
          <li>Il ne s&apos;affiche nulle part, et vous pouvez le retirer quand vous voulez.</li>
          <li>Il n&apos;est pas vérifié par SMS : un autre membre pourrait écrire un numéro qui n&apos;est pas le sien.</li>
          <li>Un numéro que vous cherchez n&apos;est pas conservé. Si vous ouvrez vos contacts, VELORA reçoit seulement celui que vous choisissez.</li>
        </ul>
      </LegalSection>
      <LegalSection title="Marché et avis">
        <ul>
          <li>Une annonce est visible par tous les membres de VELORA, même si votre compte est privé : photos, texte, prix, ville, nom et date d&apos;arrivée sur VELORA.</li>
          <li>Le texte des annonces est contrôlé automatiquement pour refuser les produits interdits. Une annonce douteuse est lue par une personne avant d&apos;être visible.</li>
          <li>Une boutique est visible par tous les membres : nom, ville, adresse, horaires, livraison et produits.</li>
          <li>Si le vendeur coche « Visible sur Google », ces mêmes informations sont lisibles par tout le monde, même sans compte, et par les moteurs de recherche. La case n&apos;est jamais cochée d&apos;avance. Quand il la décoche, la page se ferme aussitôt ; un moteur de recherche peut garder une copie quelque temps.</li>
          <li>Vos profils, publications, messages et petites annonces ne sont jamais montrés aux moteurs de recherche.</li>
          <li>Vos produits favoris ne sont vus que par vous. Le vendeur ne sait pas que vous avez gardé son produit.</li>
          <li>Votre panier n&apos;est vu que par vous. Quand vous commandez, le vendeur reçoit le nom, le numéro, l&apos;adresse et la note que vous écrivez. S&apos;il fait expédier par un fournisseur membre de VELORA, ce fournisseur les reçoit aussi. Ces informations sont effacées 90 jours après la fin de la commande.</li>
          <li>Une demande de devis est visible par tous les membres avec votre nom, votre ville et votre budget si vous l&apos;écrivez. Les devis reçus ne sont vus que par vous et par la boutique qui les envoie. Une demande finie depuis 90 jours est effacée avec ses devis.</li>
          <li>Un avis est public avec votre nom. Il reste visible si le vendeur vous bloque ou supprime son annonce. Vous pouvez le modifier ou le supprimer.</li>
          <li>Nous retenons quels vendeurs vous avez contactés depuis une annonce, pour vous permettre de donner un avis. Vous seul voyez cette liste.</li>
          <li>Déclarer « J&apos;ai payé, mais je n&apos;ai rien reçu » prévient aussi l&apos;équipe de modération.</li>
          <li>Supprimer votre compte efface vos annonces, votre boutique, vos commandes, vos demandes de devis et vos devis, les avis que vous avez écrits et ceux que vous avez reçus.</li>
        </ul>
      </LegalSection>
      <LegalSection title="Invitations">
        <p>
          Si vous créez votre compte avec le lien d&apos;un membre, nous retenons qui vous a invité. Cette personne voit votre profil dans sa
          liste d&apos;invités, la date de votre inscription, et si vous avez déjà publié. Le lien de chaque membre contient un code, pas son nom.
        </p>
      </LegalSection>
      <LegalSection title="Notifications du téléphone">
        <p>
          Elles sont coupées tant que vous ne les activez pas. Si vous les activez, nous conservons l&apos;adresse technique que votre navigateur
          donne à cet appareil. Le message passe par le service de votre navigateur : Google pour Chrome, Mozilla pour Firefox, Apple pour Safari,
          Microsoft pour Edge. Il est chiffré : ce service ne peut pas le lire. Il contient le nom de la personne et son action, jamais le texte
          du commentaire ou du message. Se déconnecter ou les désactiver efface cette adresse.
        </p>
      </LegalSection>
      <LegalSection title="Assistant et contact">
        <ul>
          <li>L&apos;aide instantanée cherche dans des réponses déjà écrites, sur votre appareil. Ce que vous y écrivez n&apos;est pas envoyé.</li>
          <li>
            Quand vous posez une question à l&apos;assistant, votre texte et vos derniers échanges passent par Vercel, puis par le fournisseur du
            modèle d&apos;intelligence artificielle : Anthropic, ou un hébergeur de ce modèle comme Amazon ou Google. Votre nom et votre adresse
            e-mail ne sont pas envoyés. N&apos;écrivez donc rien de secret.
          </li>
          <li>VELORA n&apos;enregistre pas la conversation : elle disparaît quand vous quittez la page. Nous comptons seulement le nombre de questions.</li>
          <li>Si vous nous écrivez sur WhatsApp ou nous appelez, nous voyons votre numéro. WhatsApp applique ses propres règles.</li>
        </ul>
      </LegalSection>
      <LegalSection title="Publicités et badge">
        <ul>
          <li>Les publicités sont des publications de membres, avec la mention « Sponsorisé ». Aucune régie publicitaire extérieure n&apos;est utilisée.</li>
          <li>Votre pays sert à les choisir seulement si vous l&apos;avez accepté. C&apos;est refusé par défaut, et modifiable dans Paramètres.</li>
          <li>
            Nous enregistrons les publicités que vous avez vues pour compter chaque personne une seule fois. L&apos;annonceur reçoit un total, jamais
            votre nom.
          </li>
          <li>
            Si vous payez une publicité, le badge ou l&apos;abonnement d&apos;une boutique, nous conservons le montant, l&apos;opérateur, le numéro de transaction, votre prénom, votre nom, le
            numéro utilisé pour payer et votre capture d&apos;écran. Ils servent à vérifier le paiement ; seuls vous et l&apos;administrateur pouvez les voir. VELORA ne
            reçoit jamais votre code secret et n&apos;a pas accès à votre compte Mobile Money.
          </li>
          <li>Pour le badge, nous conservons les preuves publiques que vous écrivez. Nous ne demandons pas de pièce d&apos;identité.</li>
        </ul>
      </LegalSection>
      <LegalSection title="Où sont vos données">
        <p>
          Elles sont enregistrées chez Supabase, à Paris. Le site est hébergé par Vercel, et ses pages sont préparées à Paris. Les e-mails
          d&apos;inscription et de mot de passe oublié partent d&apos;une adresse Gmail : Google reçoit donc votre adresse e-mail et le contenu de
          ces messages. Ces trois entreprises américaines traitent les données pour faire fonctionner VELORA.
        </p>
      </LegalSection>
      <LegalSection title="Protection contre les pirates et les robots">
        <ul>
          <li>
            Quand vous choisissez un mot de passe, nous vérifions s&apos;il figure dans des listes volées, grâce au service Have I Been Pwned. Il reçoit
            seulement cinq caractères d&apos;une empreinte du mot de passe : ni le mot de passe, ni votre adresse e-mail.
          </li>
          <li>Vercel, notre hébergeur, analyse les visites pour bloquer les robots et les attaques.</li>
          {TURNSTILE_SITE_KEY && (
            <li>
              Les pages de connexion et d&apos;inscription utilisent Cloudflare Turnstile pour vérifier que vous n&apos;êtes pas un robot. Cloudflare reçoit
              votre adresse IP et des informations techniques sur votre navigateur.
            </li>
          )}
        </ul>
      </LegalSection>
      <LegalSection title="Cookies">
        <p>Deux cookies seulement : l&apos;un garde votre connexion, l&apos;autre retient votre thème. Aucun ne vous suit sur d&apos;autres sites. Votre choix pour les sons et la liste des publications que vous masquez restent seulement sur votre appareil.</p>
      </LegalSection>
      <LegalSection title="Combien de temps">
        <p>
          Nous gardons vos données tant que votre compte existe. Quand vous le supprimez, votre profil, vos contenus, vos fichiers et les
          décisions de modération vous concernant sont effacés de notre base. Les journaux techniques de nos hébergeurs peuvent subsister
          quelque temps, selon leurs propres règles.
        </p>
        <p>
          Exception : la trace d&apos;un paiement (montant, opérateur, numéro de transaction, date) est gardée pour la comptabilité, sans votre
          nom, votre numéro ni votre capture d&apos;écran, effacée au prochain nettoyage de nuit, un jour au moins après son envoi.
        </p>
        <p>Une photo ou une vidéo déjà vue, ou un message vocal déjà écouté peut rester jusqu&apos;à sept jours dans la mémoire du téléphone de la personne qui l&apos;a reçu.</p>
      </LegalSection>
      <LegalSection title="Vos droits">
        <p>Tout se trouve dans Paramètres :</p>
        <ul>
          <li>corriger votre profil ;</li>
          <li>rendre votre compte privé ;</li>
          <li>télécharger une copie de vos données ;</li>
          <li>supprimer votre compte.</li>
        </ul>
        <p>
          Vous ne pouvez plus vous connecter ? Lisez{" "}
          <Link href="/supprimer-mon-compte" className="text-accent underline underline-offset-4">
            Supprimer mon compte
          </Link>
          .
        </p>
        <p>
          Vous pouvez aussi saisir l&apos;autorité de protection des données de votre pays. Au Burkina Faso, c&apos;est la CIL, dont les missions
          passent à une nouvelle autorité, l&apos;ARCOD.
        </p>
      </LegalSection>
      <ContactSection />
    </LegalPage>
  );
}
