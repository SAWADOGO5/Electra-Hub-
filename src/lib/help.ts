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
      "Touchez le + en haut de l'écran, ou « Quoi de neuf ? ». Écrivez votre texte, ajoutez jusqu'à quatre photos si vous voulez, choisissez qui peut voir (tout le monde, abonnés uniquement, ou vous uniquement), puis touchez « Publier ».",
  },
  {
    question: "Comment publier une vidéo (réel) ?",
    words: "reel reels videos film filmer clip court",
    link: { href: "/reels/nouveau", label: "Créer un réel" },
    answer:
      "Touchez « Publier », puis « Vidéo ». Touchez « Choisir une vidéo » : VELORA l'allège dans votre téléphone, gardez la page ouverte. Ajoutez une description si vous voulez, choisissez qui peut voir, puis touchez « Publier le réel ». Une vidéo dure une minute au maximum : si elle est plus longue, seule la première minute est gardée. Vous pouvez envoyer 10 vidéos par jour. Pour regarder les réels, touchez l'icône de vidéo en bas de l'écran et faites glisser vers le haut.",
  },
  {
    question: "Comment créer une page pour mon commerce ou mon art ?",
    words: "pages boutique entreprise artiste association marque creer officielle",
    link: { href: "/pages/nouvelle", label: "Créer une page" },
    answer:
      "Ouvrez le menu ☰ en haut à gauche, touchez « Pages », puis « Créer une page ». Écrivez le nom, choisissez la catégorie et touchez « Créer la page ». Ensuite, touchez les appareils photo pour ajouter la photo et la couverture. Le crayon, en haut, sert à changer le texte et à ajouter vos services et vos liens. C'est gratuit, cinq pages au maximum. Votre nom d'utilisateur s'affiche sur la page.",
  },
  {
    question: "Comment ajouter mes services, mes compétences ou le lien de ma boutique ?",
    words: "service competence lien liens boutique site whatsapp profil page langue pays",
    link: { href: "/parametres/profil", label: "Modifier mon profil" },
    answer:
      "Pour votre profil, touchez le crayon en haut de votre profil. Pour une page, ouvrez-la et touchez son crayon. Écrivez vos compétences séparées par des virgules. Touchez « Ajouter un service » ou « Ajouter un lien », écrivez le nom et l'adresse, puis « Enregistrer ». Le lien peut mener à votre boutique, votre site ou une autre page. Les membres voient une page d'alerte avant de quitter VELORA.",
  },
  {
    question: "Comment publier au nom de ma page ?",
    words: "pages publication abonnes",
    link: { href: "/pages", label: "Ouvrir mes pages" },
    answer:
      "Ouvrez votre page et touchez « Publier », ou choisissez-la dans « Publier en tant que » quand vous écrivez une publication ou un réel. Tout le monde peut voir les publications d'une page. Les commentaires que vous écrivez restent signés de votre profil. Les stories, le Marché et les messages se font aussi avec votre profil.",
  },
  {
    question: "Où voir les statistiques de mes publications ?",
    words: "statistique vues nombre combien personnes audience",
    link: { href: "/statistiques", label: "Voir mes statistiques" },
    answer:
      "Ouvrez le menu ☰, puis « Statistiques » : vous voyez les chiffres de votre profil et de chacune de vos pages. Pour une seule publication, touchez « Statistiques » juste en dessous d'elle. Vous voyez combien de personnes l'ont vue, et le nombre de réactions, de commentaires, de partages et d'enregistrements. Vous seul voyez ces chiffres. Les vues sont comptées depuis le 24 décembre 2026.",
  },
  {
    question: "Comment ajouter une story ?",
    words: "storie stories statut 24 heures",
    link: { href: "/story/nouvelle", label: "Créer une story" },
    answer:
      "Sur l'accueil, touchez « Créer une story ». Écrivez un texte sur un fond coloré, ou touchez « Choisir une photo ». Choisissez qui peut voir, puis touchez « Publier la story ». Elle disparaît après 24 heures. Ouvrez votre story et touchez « Qui a vu ? » pour connaître les personnes qui l'ont regardée, ou la corbeille pour la supprimer. Les vidéos ne sont pas encore possibles dans les stories.",
  },
  {
    question: "Comment laisser un commentaire vocal ?",
    words: "commenter voix micro parler audio",
    answer:
      "Touchez l'icône de commentaire sous une publication, puis le bouton avec un micro. Autorisez le micro si le téléphone le demande. Parlez, une minute au maximum, puis touchez la flèche pour envoyer, ou la corbeille pour annuler. Pour supprimer un commentaire envoyé, touchez les trois points à côté.",
  },
  {
    question: "Comment envoyer un message privé ?",
    words: "appel appeler video",
    link: { href: "/messages", label: "Ouvrir Messages" },
    answer:
      "Ouvrez le profil de la personne et touchez « Message ». Écrivez, ajoutez une photo si vous voulez, puis touchez la flèche. Si la personne ne vous suit pas, vous pouvez envoyer un seul texte : la suite est possible quand elle accepte. Vos conversations sont dans la bulle en haut à droite de l'écran. Les appels n'existent pas encore.",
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
    words: "telephone voiture",
    link: { href: "/marche/vendre", label: "Vendre un article" },
    answer:
      "Touchez l'icône de magasin en bas de l'écran, ou Menu, puis « Marché ». Touchez « Vendre », ajoutez de une à quatre photos, écrivez le titre, le prix et la ville, puis touchez « Mettre en vente ». C'est gratuit, à partir de 18 ans. Pour changer le prix, marquer l'article comme vendu ou supprimer l'annonce, ouvrez « Mes annonces » et touchez l'article.",
  },
  {
    question: "Comment ouvrir ma boutique ?",
    words: "creer magasin entreprise service competence vendre produit abonnement",
    web: true,
    link: { href: "/marche/boutique", label: "Ouvrir Ma boutique" },
    answer:
      "Ouvrez « Marché », puis touchez « Ma boutique ». Écrivez le nom, la ville et la livraison, puis touchez « Ouvrir ma boutique ». Le premier mois est gratuit. Ensuite, la boutique demande un abonnement d'un mois ou d'un an : le prix s'affiche sur la page. Payez avec Orange Money, Moov Money ou Wave et envoyez la capture d'écran. Rien n'est prélevé automatiquement. Sans abonnement, vos produits sont gardés mais cachés. Les petites annonces restent gratuites.",
  },
  {
    question: "Comment ajouter des produits ou des services à ma boutique ?",
    words: "stock gros quantite lot prix produit boutique",
    link: { href: "/marche/boutique", label: "Ouvrir Ma boutique" },
    answer:
      "Dans « Marché », touchez « Ma boutique », puis « Ajouter un produit ». Ajoutez les photos, le titre et le prix, puis touchez « Mettre en vente ». Pour un service, choisissez la catégorie « Services et compétences » et laissez le stock vide. Pour la vente en gros, écrivez une quantité minimale et un prix plus bas à partir d'une quantité. Vos produits apparaissent dans votre boutique et dans le Marché.",
  },
  {
    question: "Comment commander dans une boutique ?",
    words: "panier commande commander acheter livraison colis suivre",
    link: { href: "/marche/commandes", label: "Ouvrir Commandes" },
    answer:
      "Sur le produit, choisissez la quantité et touchez « Ajouter au panier ». Ouvrez « Panier », touchez « Commander », écrivez l'adresse de livraison et envoyez. Le vendeur accepte ou refuse : vous recevez une notification. VELORA ne reçoit pas l'argent : convenez du paiement avec le vendeur, de préférence à la réception. Quand le colis arrive, ouvrez « Commandes » et touchez « J'ai reçu ma commande ».",
  },
  {
    question: "Comment garder un produit en favori ?",
    words: "favoris favori coeur garder enregistrer produit retrouver",
    link: { href: "/marche/favoris", label: "Ouvrir Favoris" },
    answer:
      "Ouvrez le produit dans « Marché » et touchez « Ajouter aux favoris ». Pour le retrouver, ouvrez « Marché », puis « Favoris ». Vous seul voyez cette liste.",
  },
  {
    question: "Comment montrer ma boutique sur Google ?",
    words: "google internet recherche referencement public lien site visible",
    link: { href: "/marche/boutique", label: "Ouvrir Ma boutique" },
    answer:
      "Ouvrez « Marché », puis « Ma boutique ». Dans « Informations de la boutique », cochez « Visible sur Google » et touchez « Enregistrer ». Votre boutique et ses produits ont alors un lien public, que vous pouvez envoyer par WhatsApp. Google visite ces pages quand il le décide : cela peut prendre plusieurs jours ou semaines, et VELORA ne peut pas garantir la place dans les résultats.",
  },
  {
    question: "Comment demander un devis ?",
    words: "devis demande prix fournisseur chercher cherche comparer grossiste rfq",
    link: { href: "/marche/devis/nouveau", label: "Demander un devis" },
    answer:
      "Ouvrez « Marché », puis « Demandes de devis » et « Demander un devis ». Écrivez ce que vous cherchez, la quantité et la ville. C'est gratuit, à partir de 18 ans. Les boutiques ouvertes répondent avec leur prix pendant 30 jours, et vous seul voyez leurs devis. Pour choisir, touchez « Accepter ce devis » et écrivez l'adresse de livraison : cela crée une commande. Vous payez la boutique directement. Pour répondre à une demande, il faut une boutique ouverte.",
  },
  {
    question: "Comment revendre le produit d'un fournisseur (dropshipping) ?",
    words: "revente revendre revendeur fournisseur dropshipping dropship",
    link: { href: "/marche?vue=revente", label: "Voir les produits à revendre" },
    answer:
      "Il faut une boutique ouverte. Dans « Marché », touchez « À revendre », ouvrez un produit, écrivez votre prix et touchez « Ajouter à ma boutique ». Quand un client commande, acceptez, puis touchez « Commander au fournisseur » : il reçoit l'adresse de votre client et expédie. Vous payez le fournisseur directement. Vérifiez d'abord ses avis et ses délais : votre client compte sur vous.",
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
    link: { href: "/parametres/confidentialite", label: "Ouvrir Paramètres" },
    answer:
      "Ouvrez le menu ☰ en haut à gauche, Paramètres, puis « Confidentialité », et désactivez « Demandes de message ». Seules les personnes que vous suivez pourront alors commencer une conversation. Pour arrêter une personne précise, ouvrez son profil et touchez « Bloquer ».",
  },
  {
    question: "Qu'est-ce que je gagne en invitant des amis ?",
    link: { href: "/parrainage", label: "Inviter des amis" },
    answer:
      "Ouvrez le menu ☰ en haut à gauche, puis « Inviter des amis », et envoyez votre lien. Quand un ami s'inscrit avec ce lien et publie pour la première fois, vous gagnez 1 jour de publicité. Pour l'utiliser, touchez les trois points sur votre publication, puis « Booster la publication », et cochez « Utiliser mes jours offerts ». Ces jours ne sont pas de l'argent et ne se retirent pas. Maximum : 30 invitations récompensées en 30 jours.",
  },
  {
    question: "Comment modifier une publication ?",
    words: "corriger changer texte epingler",
    answer:
      "Touchez les trois points sur votre publication, puis « Modifier la publication ». Vous pouvez changer le texte, qui la voit et qui la commente. Pour les photos, touchez la croix pour en retirer une, ou « Photo » pour en ajouter (quatre au maximum), puis « Enregistrer ». La mention « Modifiée » s'affiche si le texte ou les photos changent. Le texte et les photos d'une publication sponsorisée ne peuvent pas changer pendant sa publicité. Dans le même menu, « Épingler sur mon profil » la place en haut de votre profil.",
  },
  {
    question: "Comment supprimer une publication, ou la récupérer ?",
    words: "corbeille effacer restaurer",
    link: { href: "/corbeille", label: "Ouvrir la corbeille" },
    answer:
      "Touchez les trois points sur votre publication, puis « Mettre à la corbeille ». Plus personne ne la voit, sauf vous. Pendant 30 jours, vous pouvez la restaurer depuis la corbeille, dans Paramètres. Ensuite elle s'efface définitivement. « Supprimer définitivement » l'efface tout de suite.",
  },
  {
    question: "Comment partager une publication ou une actualité ?",
    words: "repartager envoyer whatsapp lien",
    answer:
      "Touchez « Partager » sous la publication. « Partager dans mon fil » la publie chez vous, avec votre avis si vous voulez, et montre toujours l'auteur. Vous pouvez aussi l'envoyer par WhatsApp ou copier le lien : il s'ouvre pour les personnes qui ont un compte VELORA. Seules les publications visibles par tout le monde se partagent dans le fil. Sous chaque titre des Actualités, « Partager » fait la même chose.",
  },
  {
    question: "Comment choisir qui peut commenter ?",
    words: "fermer bloquer commentaires",
    link: { href: "/parametres/publications", label: "Choix par défaut" },
    answer:
      "Touchez les trois points sur votre publication, puis « Qui peut commenter ? » : tout le monde, mes abonnés ou personne. Vous pouvez toujours commenter vous-même. Le choix de départ de vos prochaines publications se règle dans Paramètres, « Publications ».",
  },
  {
    question: "Comment déconnecter un autre téléphone, ou changer mon mot de passe ?",
    words: "appareil vole perdu pirate securite session",
    link: { href: "/parametres/compte", label: "Compte et sécurité" },
    answer:
      "Ouvrez le menu ☰ en haut à gauche, Paramètres, puis « Compte et sécurité ». La liste montre les appareils où votre compte est ouvert. Touchez « Déconnecter » à côté de celui que vous ne reconnaissez pas : son accès se coupe au plus tard dans une heure. Changer votre mot de passe déconnecte aussi tous les autres appareils.",
  },
  {
    question: "Comment agrandir le texte ou consommer moins d'Internet ?",
    words: "taille lettre petit contraste forfait donnees economiser theme sombre noir blanc clair couleur",
    link: { href: "/parametres/affichage", label: "Affichage" },
    answer:
      "Ouvrez le menu ☰ en haut à gauche, puis Paramètres. « Affichage et accessibilité » règle le mode sombre, la taille du texte, le contraste et les animations. « Données mobiles » contient l'économiseur : les photos des publications se chargent seulement quand vous les touchez.",
  },
  {
    question: "Comment changer mon nom, ma photo ou ma couverture ?",
    link: { href: "/parametres/profil", label: "Ouvrir Paramètres" },
    answer:
      "Ouvrez le menu ☰ en haut à gauche, Paramètres, puis « Profil ». Touchez « Changer la photo de profil » ou « Changer la couverture », ou modifiez vos informations puis touchez « Enregistrer ». Si votre compte est vérifié, changer de nom retire le badge.",
  },
  {
    question: "Comment rendre mon compte privé ?",
    link: { href: "/parametres/confidentialite", label: "Ouvrir Paramètres" },
    answer:
      "Ouvrez le menu ☰ en haut à gauche, Paramètres, puis « Confidentialité », et activez « Compte privé ». Les nouvelles personnes devront alors envoyer une demande, que vous acceptez ou refusez dans « Demandes ».",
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
      "Ouvrez « Notifications », touchez « Activer les notifications », puis « Autoriser ». Sur iPhone, ajoutez d'abord VELORA à l'écran d'accueil. Les sons se règlent dans Menu, Paramètres, « Notifications et sons ».",
  },
  {
    question: "VELORA est-il gratuit ?",
    words: "prix payer payant cout abonnement",
    web: true,
    answer:
      "Oui. S'inscrire, publier, discuter, faire des stories et des réels, créer une page, acheter et publier une petite annonce au Marché est gratuit. Trois options sont payantes : la publicité, le badge vert et l'abonnement d'une boutique, dont le premier mois est gratuit.",
  },
  {
    question: "Comment obtenir le badge vert ?",
    web: true,
    link: { href: "/verification", label: "Demander le badge" },
    answer:
      "Ouvrez le menu ☰ en haut à gauche, puis Vérification. Donnez des preuves publiques de votre identité, comme un site ou une page officielle, puis touchez « Continuer vers le paiement ». Le badge est payant et valable un an : le prix s'affiche sur la page. Payez avec Orange Money, Moov Money ou Wave, ajoutez la capture d'écran et touchez « Envoyer ». Une personne examine vos preuves et le paiement. Si la demande est refusée, l'argent reçu vous est renvoyé. N'envoyez pas de pièce d'identité et ne donnez jamais votre code secret.",
  },
  {
    question: "Comment booster une publication et payer la publicité ?",
    web: true,
    link: { href: "/promouvoir", label: "Ouvrir Publicités" },
    answer:
      "Touchez les trois points sur votre publication, puis « Booster la publication ». Elle doit être visible par tout le monde. Choisissez le pays et la durée : le prix s'affiche s'il y en a un. Touchez « Continuer vers le paiement » : écrivez votre prénom, votre nom et votre numéro, puis payez avec le code affiché. Écrivez le numéro de transaction, ajoutez la capture d'écran du paiement et touchez « Envoyer ». Une personne vérifie, puis la publicité commence. Si elle est refusée, l'argent reçu vous est renvoyé. Pour finir plus tard, touchez le mégaphone en bas de l'écran. Ne donnez jamais votre code secret.",
  },
  {
    question: "Comment récupérer mes données ou supprimer mon compte ?",
    link: { href: "/parametres", label: "Ouvrir Paramètres" },
    answer:
      "Ouvrez le menu ☰ en haut à gauche, puis Paramètres. Dans « Compte et sécurité », « Télécharger mes données » donne une copie de vos informations. Tout en bas de Paramètres, « Supprimer mon compte » efface le compte après confirmation avec votre mot de passe. C'est impossible à annuler.",
  },
];
