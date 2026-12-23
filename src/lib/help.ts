/** Aide de VELORA. Ces réponses s'affichent sur /aide et sont la seule source de l'assistant : les tenir à jour. */
export const SUPPORT_PHONE = "+22672953854";
export const SUPPORT_LABEL = "+226 72 95 38 54";
export const WHATSAPP_URL = `https://wa.me/${SUPPORT_PHONE.slice(1)}?text=${encodeURIComponent("Bonjour, j'ai besoin d'aide sur VELORA : ")}`;

type HelpEntry = {
  question: string;
  answer: string;
  /** Autres mots employés par les membres, pour l'aide instantanée. */
  words?: string;
  /** Parle de prix ou de paiement à VELORA : caché dans l'application Play Store. */
  web?: true;
  /** Page où agir, affichée comme un bouton. */
  link?: { href: string; label: string };
};

export const HELP: HelpEntry[] = [
  {
    question: "Je n'ai pas reçu l'e-mail d'inscription",
    answer:
      "Attendez quelques minutes, puis regardez dans les courriers indésirables (spam). Vérifiez aussi que l'adresse e-mail est bien écrite. Toujours rien ? Contactez-nous par WhatsApp ou par téléphone.",
  },
  {
    question: "J'ai oublié mon mot de passe",
    words: "connecter connexion entrer",
    link: { href: "/mot-de-passe-oublie", label: "Choisir un nouveau mot de passe" },
    answer:
      "Sur la page de connexion, touchez « Mot de passe oublié », écrivez votre adresse e-mail, puis touchez « Recevoir le lien ». Ouvrez le lien reçu par e-mail et choisissez un nouveau mot de passe d'au moins 10 caractères.",
  },
  {
    question: "Comment installer VELORA sur mon téléphone ?",
    words: "telecharger application appli apk play store icone",
    link: { href: "/installer", label: "Installer VELORA" },
    answer:
      "Ouvrez la page « Installer VELORA » dans Chrome, puis touchez « Installer VELORA ». Sur iPhone, ouvrez-la dans Safari et suivez les étapes affichées. Si vous voyez encore l'ancienne icône, supprimez-la et installez de nouveau. L'application n'est pas encore sur le Play Store : refusez tout fichier APK envoyé par une autre personne.",
  },
  {
    question: "Où voir les actualités et le football ?",
    words: "actualite info journal match sport resultat news",
    link: { href: "/fil?vue=actualites", label: "Ouvrir Actualités" },
    answer:
      "Touchez Accueil, puis « Actualités ». Choisissez Football, Sport, Afrique ou À la une. Touchez un titre pour lire l'article sur le site du média. VELORA n'écrit pas ces articles.",
  },
  {
    question: "Comment publier un texte ou une photo ?",
    link: { href: "/publier", label: "Publier" },
    answer:
      "Touchez « Publier » en bas de l'écran. Écrivez votre texte, ajoutez jusqu'à quatre photos si vous voulez, choisissez qui peut voir (tout le monde, abonnés uniquement, ou vous uniquement), puis touchez « Publier ».",
  },
  {
    question: "Comment envoyer un message privé ?",
    words: "appel appeler video",
    link: { href: "/messages", label: "Ouvrir Messages" },
    answer:
      "Ouvrez le profil de la personne et touchez « Message ». Écrivez, ajoutez une photo si vous voulez, puis touchez la flèche. Si la personne ne vous suit pas, vous pouvez envoyer un seul texte : la suite est possible quand elle accepte. Vos conversations sont dans « Messages », en bas de l'écran. Les appels n'existent pas encore.",
  },
  {
    question: "Comment créer un groupe de discussion ?",
    link: { href: "/groupes/nouveau", label: "Nouveau groupe" },
    answer:
      "Ouvrez « Messages », puis touchez « Nouveau groupe ». Donnez un nom, cochez les personnes et touchez « Créer le groupe ». Vous pouvez ajouter les personnes qui vous suivent ou avec qui vous discutez déjà, jusqu'à 100 membres. Pour les autres, touchez le nom du groupe en haut, puis « Créer un lien » et envoyez-le. Au même endroit, vous réglez la photo, les administrateurs et la sourdine, et vous pouvez quitter le groupe.",
  },
  {
    question: "Comment trouver une personne avec son numéro ?",
    words: "trouver chercher",
    link: { href: "/numero", label: "Chercher par numéro" },
    answer:
      "Ouvrez « Messages », puis touchez « Par numéro ». Écrivez le numéro et touchez « Chercher ». La personne doit avoir ajouté son numéro au même endroit, dans « Se faire trouver ». Les numéros ne sont pas vérifiés par SMS : assurez-vous que c'est bien la bonne personne. Votre propre numéro ne s'affiche jamais sur votre profil.",
  },
  {
    question: "Comment vendre un article ?",
    words: "telephone voiture boutique",
    link: { href: "/marche/vendre", label: "Vendre un article" },
    answer:
      "Touchez l'icône de magasin en haut de l'écran, ou Menu, puis « Marché ». Touchez « Vendre », ajoutez de une à quatre photos, écrivez le titre, le prix et la ville, puis touchez « Mettre en vente ». C'est gratuit, à partir de 18 ans. Pour changer le prix, marquer l'article comme vendu ou supprimer l'annonce, ouvrez « Mes annonces » et touchez l'article.",
  },
  {
    question: "Comment acheter sans me faire arnaquer ?",
    words: "rembourser livraison",
    link: { href: "/marche", label: "Ouvrir le Marché" },
    answer:
      "Sur l'annonce, regardez les avis du vendeur et sa date d'arrivée, puis touchez « Contacter le vendeur ». Voyez l'article dans un lieu public avant de payer. N'envoyez pas d'argent à l'avance à un inconnu et ne donnez jamais votre code secret. Le badge vert confirme l'identité, pas la qualité des articles. VELORA ne reçoit pas l'argent des ventes et ne peut pas rembourser.",
  },
  {
    question: "Comment donner un avis sur un vendeur ?",
    words: "jamais recu",
    link: { href: "/marche/avis", label: "Donner un avis" },
    answer:
      "Ouvrez « Marché », puis « Donner un avis ». Vous y trouvez les vendeurs contactés depuis une annonce. L'avis s'ouvre quand le vendeur a répondu à votre message sur VELORA. Si vous avez payé sans rien recevoir, choisissez « J'ai payé, mais je n'ai rien reçu » : l'équipe sera prévenue. Le vendeur ne peut pas effacer votre avis, même s'il vous bloque.",
  },
  {
    question: "Comment envoyer un message vocal ?",
    answer:
      "Dans une conversation acceptée, touchez le micro à droite, puis « Autoriser » la première fois. Parlez, puis touchez la flèche pour envoyer, ou la poubelle pour annuler. Un message vocal dure 3 minutes au maximum. Si le micro est bloqué, touchez l'icône à gauche de l'adresse du site, puis Autorisations.",
  },
  {
    question: "Comment ne plus recevoir de messages d'inconnus ?",
    link: { href: "/parametres", label: "Ouvrir Paramètres" },
    answer:
      "Ouvrez Menu, puis Paramètres, et désactivez « Demandes de message ». Seules les personnes que vous suivez pourront alors commencer une conversation. Pour arrêter une personne précise, ouvrez son profil et touchez « Bloquer ».",
  },
  {
    question: "Qu'est-ce que je gagne en invitant des amis ?",
    link: { href: "/parrainage", label: "Inviter des amis" },
    answer:
      "Ouvrez Menu, puis « Inviter des amis », et envoyez votre lien. Quand un ami s'inscrit avec ce lien et publie pour la première fois, vous gagnez 1 jour de publicité. Pour l'utiliser, touchez « Sponsoriser » sous votre publication et cochez « Utiliser mes jours offerts ». Ces jours ne sont pas de l'argent et ne se retirent pas. Maximum : 30 invitations récompensées en 30 jours.",
  },
  {
    question: "Comment supprimer une publication ?",
    answer:
      "Touchez les trois points sur votre publication, puis « Supprimer ». C'est définitif. Une publication ne peut pas encore être modifiée : il faut la supprimer et la refaire.",
  },
  {
    question: "Comment changer mon nom, ma photo ou ma couverture ?",
    link: { href: "/parametres", label: "Ouvrir Paramètres" },
    answer:
      "Ouvrez Menu, puis Paramètres. Dans « Profil », touchez « Changer la photo de profil » ou « Changer la couverture », ou modifiez vos informations puis touchez « Enregistrer ». Si votre compte est vérifié, changer de nom retire le badge.",
  },
  {
    question: "Comment rendre mon compte privé ?",
    link: { href: "/parametres", label: "Ouvrir Paramètres" },
    answer:
      "Ouvrez Menu, puis Paramètres, et activez « Compte privé ». Les nouvelles personnes devront alors envoyer une demande, que vous acceptez ou refusez dans « Demandes ».",
  },
  {
    question: "Pourquoi mon annonce est refusée ou en vérification ?",
    words: "bloquee cachee invisible attente interdit",
    link: { href: "/regles", label: "Lire les règles" },
    answer:
      "VELORA refuse les annonces qui parlent de drogue, d'armes, de faux documents ou d'autres produits interdits. Si un mot de votre texte peut désigner un produit interdit, l'annonce reste cachée avec la mention « En vérification » jusqu'à la décision d'une personne de l'équipe. Vous pouvez contacter l'équipe si vous pensez que c'est une erreur.",
  },
  {
    question: "Quelqu'un me demande un code ou m'envoie un lien bizarre",
    words: "faux site pirate piratage hacker securite otp sms",
    answer:
      "Ne donnez jamais votre mot de passe, un code reçu ou votre code secret Mobile Money, même à une personne qui dit être de l'équipe VELORA. Quand vous touchez un lien écrit par un membre, VELORA montre d'abord le vrai nom du site : au moindre doute, fermez la page. Touchez ensuite les trois points près du message pour le signaler. Si vous avez déjà donné votre mot de passe, changez-le tout de suite avec « Mot de passe oublié ».",
  },
  {
    question: "Quelqu'un me dérange. Que faire ?",
    answer:
      "Ouvrez le profil de la personne et touchez « Bloquer ». Pour signaler un contenu, touchez les trois points à côté, puis choisissez un motif. La personne ne saura pas que c'est vous. En cas de danger, appelez d'abord la police ou les secours.",
  },
  {
    question: "Comment recevoir les notifications sur mon téléphone ?",
    link: { href: "/notifications", label: "Ouvrir Notifications" },
    answer:
      "Ouvrez « Notifications », touchez « Activer les notifications », puis « Autoriser ». Sur iPhone, ajoutez d'abord VELORA à l'écran d'accueil. Les sons se règlent dans Menu, Paramètres, « Sons ».",
  },
  {
    question: "Comment obtenir le badge vert ?",
    link: { href: "/verification", label: "Demander le badge" },
    answer:
      "Ouvrez Menu, puis Vérification. Donnez des preuves publiques de votre identité, comme un site ou une page officielle, puis touchez « Demander la vérification ». Une personne examine la demande. N'envoyez pas de pièce d'identité.",
  },
  {
    question: "Comment faire une publicité et la payer ?",
    web: true,
    link: { href: "/promouvoir", label: "Ouvrir Publicités" },
    answer:
      "Ouvrez votre profil et touchez « Sponsoriser » sous une publication visible par tout le monde. Choisissez le pays et la durée : le prix s'affiche s'il y en a un. Après l'acceptation, ouvrez Menu, puis Publicités : vous y trouverez le numéro où payer. Envoyez l'argent, écrivez le numéro de transaction et touchez « J'ai payé ». Une personne vérifie, puis la publicité commence. Ne donnez jamais votre code secret.",
  },
  {
    question: "Comment récupérer mes données ou supprimer mon compte ?",
    link: { href: "/parametres", label: "Ouvrir Paramètres" },
    answer:
      "Ouvrez Menu, puis Paramètres. « Télécharger mes données » donne une copie de vos informations. Tout en bas, « Supprimer définitivement » efface le compte après confirmation avec votre mot de passe. C'est impossible à annuler.",
  },
];
