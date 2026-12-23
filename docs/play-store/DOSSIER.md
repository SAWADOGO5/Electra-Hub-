# Dossier Play Store de VELORA

Tout ce qu'il faut copier dans la Play Console. Les noms des rubriques peuvent changer un peu.

## 1. Fiche du magasin

**Nom de l'application**

```
VELORA
```

**Description courte**

```
Publiez, discutez et vendez. Vous choisissez qui voit vos publications.
```

**Description complète**

```
VELORA est un réseau social né d'une vision africaine et ouvert au monde entier.

PUBLIEZ
Partagez du texte et jusqu'à quatre photos. Elles sont compressées dans votre téléphone pour économiser vos données.

CHOISISSEZ QUI VOIT
Tout le monde, vos abonnés, ou vous seul. Vous pouvez aussi rendre votre compte privé.

DISCUTEZ
Messages privés, photos, messages vocaux et groupes jusqu'à 100 personnes. Les inconnus doivent d'abord vous envoyer une demande.

ACHETEZ ET VENDEZ
Le Marché réunit les annonces des membres. Vous contactez le vendeur, et vous pouvez laisser un avis qu'il ne peut pas effacer. VELORA ne gère pas le paiement entre acheteur et vendeur : voyez l'article avant de payer.

SUIVEZ L'ACTUALITÉ
Football, sport, Afrique : les titres de médias connus, avec un lien vers l'article d'origine.

RESTEZ PROTÉGÉ
Signalez un contenu, bloquez une personne, et recevez une alerte avant d'ouvrir un lien vers un autre site.

GARDEZ LE CONTRÔLE
Téléchargez vos données ou supprimez votre compte quand vous voulez, dans Paramètres.

VELORA est réservé aux personnes de 18 ans ou plus. Une connexion Internet et un compte gratuit sont nécessaires. Des publications sponsorisées peuvent apparaître, toujours avec la mention « Sponsorisé ».
```

**Images** (dossier `images`)

| Rubrique | Fichier |
|---|---|
| Icône | `icone-512.png` |
| Image de présentation | `banniere-1024x500.png` |
| Captures du téléphone | `1-accueil.png` à `6-publier.png`, dans l'ordre |

Les captures montrent la vraie application avec des comptes nommés « exemple ».

**Catégorie :** Réseaux sociaux. **Langue par défaut :** français (France).

## 2. Adresses à donner

| Demande de Google | Adresse |
|---|---|
| Règles de confidentialité | https://velora-khaki-three.vercel.app/confidentialite |
| Suppression de compte | https://velora-khaki-three.vercel.app/supprimer-mon-compte |
| Normes de protection des enfants | https://velora-khaki-three.vercel.app/protection-des-enfants |

## 3. Contenu de l'application

- **Annonces publicitaires :** oui (publications sponsorisées).
- **Âge cible :** 18 ans et plus seulement.
- **Application d'actualités :** VELORA est d'abord un réseau social, mais affiche des titres de médias avec leur nom et un lien. Lire la question de Google au moment de répondre et le dire honnêtement.
- **Application de santé, gouvernementale ou financière :** non.
- **Classification du contenu :** application sociale ; les membres publient et discutent entre eux ; il existe un signalement, un blocage et une modération ; aucun partage de la position ; pas de jeu d'argent.
- **Accès à l'application :** une connexion est nécessaire. Créer un compte réservé à l'examen de Google, sans rôle d'administrateur, et écrire ses identifiants dans la Play Console seulement. Jamais votre propre mot de passe.
- **Sécurité des enfants :** Google demande de certifier que les règles sont appliquées, que les cas confirmés sont transmis aux autorités, et de nommer un contact. C'est un engagement de la personne responsable.

## 4. Sécurité des données

- Données chiffrées pendant le transfert : **oui**.
- Le membre peut demander la suppression : **oui**.
- Données vendues ou partagées à d'autres entreprises pour leur propre usage : **non**. Supabase, Vercel, Google (e-mails) et Cloudflare sont des prestataires.

| Type de données | Collecté | Obligatoire ? | Raison |
|---|---|---|---|
| Nom, adresse e-mail, identifiant | Oui | Obligatoire | Compte, fonctionnement |
| Date de naissance, pays, langue (« autres informations ») | Oui | Obligatoire | Âge minimum, fonctionnement |
| Numéro de téléphone | Oui | Facultatif | Être trouvé par ses proches |
| Informations de paiement d'une publicité (opérateur, numéro de transaction) | Oui | Facultatif | Vérifier le paiement |
| Messages dans l'application | Oui | Facultatif | Fonctionnement |
| Photos | Oui | Facultatif | Fonctionnement |
| Enregistrements vocaux | Oui | Facultatif | Messages vocaux |
| Publications, commentaires, annonces, réactions | Oui | Facultatif | Fonctionnement |
| Publicités vues | Oui | Obligatoire | Mesure des publicités |
| Adresse technique de l'appareil pour les notifications | Oui | Facultatif | Notifications |
| Position du téléphone | Non | | |
| Liste des contacts | Non : seul le numéro choisi est lu, et il n'est pas gardé | | |

## 5. À décider avant d'envoyer l'application

1. **Adresse du site.** L'application Android est liée à une adresse. Mieux vaut acheter le nom de domaine avant : en changer après oblige à publier une nouvelle version.
2. **Paiement des publicités.** Réglé : l'application Play Store n'affiche ni prix ni paiement de publicité. Il faut pour cela lui donner exactement cette adresse de départ : `/?app=play`. Les jours offerts y restent utilisables. Sur le même téléphone, Chrome cache aussi le paiement, car il partage sa mémoire avec l'application. Le paiement se fait alors depuis un autre appareil.
3. **Identité.** Les pages légales portent le nom du responsable (Mahamadi SAWADOGO). Elles restent marquées « version provisoire ».

## 6. Fabriquer l'application (plus tard)

1. Compte Play Console vérifié.
2. Fabriquer le fichier Android à partir du site, par exemple avec https://www.pwabuilder.com, avec `/?app=play` comme adresse de départ (« Start URL »).
3. **Garder la clé de signature et son mot de passe en lieu sûr, jamais dans GitHub ni dans une discussion.**
4. Donner à Claude le nom du paquet et l'empreinte SHA-256 affichée par la Play Console (ce n'est pas un secret) : il ajoutera `/.well-known/assetlinks.json`, sinon la barre du navigateur reste visible.
5. Test fermé : au moins 12 testeurs inscrits pendant 14 jours de suite, puis demande de publication.
