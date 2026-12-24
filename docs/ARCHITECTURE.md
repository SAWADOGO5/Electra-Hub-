# Architecture et plan de VELORA

## 1. Analyse du cahier des charges

Le cahier des charges réunit l'équivalent de six grandes applications. Trois conséquences guident ce plan :

1. **L'ordre compte plus que la quantité.** Un réseau vide n'attire personne : le socle social doit être fiable avant la vidéo.
2. **La vidéo et les appels sont les vrais postes de coût.** Le texte et les photos coûtent très peu, la vidéo coûte à chaque lecture.
3. **La modération n'est pas une option.** Elle doit exister avant une ouverture au grand public, donc plus tôt que la phase 7.

## 2. Vue d'ensemble

```
Téléphone / ordinateur
   │  pages, photos des publications            │ envoi direct des photos compressées
   ▼                                            ▼
Vercel : Next.js ── au nom du membre ──► Supabase
  affichage, validation                    ├─ Auth      comptes et sessions
                                           ├─ PostgreSQL + RLS   données et permissions
                                           └─ Storage   fichiers
Plus tard : service vidéo · service d'appels · modèle d'IA · prestataire de paiement
```

- **La base décide des droits.** Chaque requête est faite au nom du membre et filtrée par PostgreSQL (Row Level
  Security). Un défaut d'affichage ne peut donc pas révéler une publication privée.
- **Aucune clé secrète dans l'application** à ce stade : rien à voler dans le code ni dans Vercel.
- **Économie de données** : photos réduites à 1 600 px dans le téléphone (la position GPS disparaît aussi), mises en
  mémoire par le navigateur, suite du fil chargée à la demande.

### Données

| Table | Rôle |
| --- | --- |
| `profiles` / `profile_private` | Profil visible / date de naissance, lisible par son seul propriétaire |
| `user_roles` | Modérateur, administrateur : aucune écriture depuis l'application |
| `follows`, `blocks` | Abonnements (avec demande pour les comptes privés), blocages |
| `posts`, `post_media` | Publications et photos |
| `reactions`, `comments` | Interactions, réponses sur un niveau |
| `saves` | Publications enregistrées, visibles de leur seul propriétaire |
| `notifications` | Créées par la base (triggers), jamais par l'application |
| `verification_requests` | Demandes de badge et preuves publiques, sans pièce d'identité |
| `sponsorships` | Publications sponsorisées : pays, durée, état, nombre de personnes |
| `ad_payments` | Paiements manuels des publicités ; la trace reste sans nom après suppression |
| `private.ad_payment_settings`, `private.ad_prices` | Numéros, titulaire et prix ; paiement désactivé par défaut |
| `push_subscriptions` | Appareils inscrits aux notifications du téléphone |
| `private.assistant_days` | Nombre de questions à l'assistant par jour, sans leur texte |
| `conversations`, `messages` | Messages privés à deux ; écrits uniquement par des fonctions, relus toutes les 4 secondes quand la conversation est à l'écran. Le navigateur lit directement Supabase (`sync_conversation`) |
| `groups`, `group_members` | Groupes de 100 membres au plus. Leurs messages sont dans `messages` (`group_id`), relus par `sync_group` |
| `listings`, `listing_media` | Annonces du Marché, 18 ans et plus. Photos dans « post-media ». Écrites par `save_listing` |
| `stories`, `story_views` | Stories et qui les a vues. Écrites par `create_story` et `see_story` ; illisibles après `expires_at` |
| `post_media.video_path` | Réel : une publication dont l'image est l'aperçu d'une vidéo du dossier privé « post-videos » |
| `market_contacts` | Qui a écrit à quel vendeur depuis une annonce ; ouvre le droit à un avis quand le vendeur répond |
| `reviews` | Un avis par acheteur et par vendeur, que le vendeur ne peut pas effacer. « Jamais reçu » crée un signalement |
| `profile_private.phone` | Numéro facultatif, non vérifié, cherché en entier par `find_by_phone` ; 40 recherches par jour |
| `referrals`, `ad_day_entries` | Parrainages ; registre des jours de publicité gagnés, dépensés et rendus |
| `reports` | Signalements et suite donnée |
| `suspensions` | Comptes suspendus : motif et date de fin |
| `private.moderation_log` | Journal des décisions, invisible depuis l'API |

### Dossiers

```
src/app/            pages : (compte) connexion et inscription · (app) espace membre
src/actions/        modifications, exécutées sur le serveur
src/components/     éléments d'interface réutilisables
src/lib/            lectures, validation, sessions, textes d'erreur
supabase/           base de données : migrations et e-mails
tests/              unitaires · intégration (sécurité) · e2e (parcours navigateur)
```

### Dépendances

Volontairement peu nombreuses : `next`, `react`, `@supabase/supabase-js`, `@supabase/ssr`, `zod` (validation),
`lucide-react` (icônes), `libphonenumber-js` (numéros, côté serveur), `@anthropic-ai/sdk` et `@vercel/oidc` (assistant) et Tailwind CSS. Tests : `vitest` et `playwright`.

## 3. Services externes

| Besoin | Recommandation | Quand |
| --- | --- | --- |
| Hébergement | Vercel | Maintenant |
| Base, comptes, fichiers | Supabase | Maintenant |
| Envoi d'e-mails | Gmail (essai, réglé dans Supabase le 22 décembre 2026), puis Brevo ou Resend avec un nom de domaine | Essai en cours, **à changer avant le lancement** |
| Vidéo | Mux, Cloudflare Stream ou Bunny Stream, à comparer sur un test | Phase 4 |
| Appels | LiveKit (peut aussi s'héberger soi-même) | Phase 6 |
| IA | API d'un modèle, appelée depuis le serveur, avec quota par membre | Phase 6 |
| Mobile Money | Agrégateur autorisé dans vos pays (CinetPay, PayDunya, Flutterwave…), à vérifier | Phase 6 |

## 4. Plan

| Phase | Contenu | État |
| --- | --- | --- |
| 1 | Architecture, identité, accueil, navigation | Fait |
| 2 | Comptes, profils, base, paramètres | Fait |
| 3 | Publications, fil, commentaires, réactions, abonnements | Fait, sauf la liste ci-dessous |
| 3 bis | Modération minimale (traiter les signalements, retirer, suspendre) | Fait |
| 3 ter | Conditions, confidentialité, règles de la communauté | En ligne, version provisoire : responsable indiqué, relecture par un juriste à faire |
| 3 quater | Accueil et menu en cartes, enregistrements, notifications dans l'application | Fait |
| 3 quinquies | Badge de vérification, publications sponsorisées (gratuites, activées par l'administrateur) | Fait |
| 3 octies | Partage, modification (texte et photos), épinglage, commentaires limités, corbeille, réglages en base, appareils connectés | Fait |
| 3 septies | Messages privés à deux, parrainage | Fait |
| 3 sexies | Commentaires vocaux, stories (photo ou texte, 24 h), réels (vidéo d'une minute), images des actualités | **Fait** |
| 4 | Moments, puis Shorts, puis Studio | Non commencé |
| 5 | Messagerie, groupes | Fait (sans appels) |
| 5 bis | Marché et avis | Fait (paiement direct entre membres) |
| 6 | Espace pro, IA, paiements, appels | Non commencé |
| 7 | Administration complète, audit de sécurité externe, montée en charge | Non commencé |

Reste de la phase 3 : mentions, hashtags, vidéos dans les stories, recherche de publications, classement personnalisé (le fil est chronologique) et interface en d'autres langues.

## 5. Risques

| Risque | Conséquence | Réponse |
| --- | --- | --- |
| Coût de la vidéo | Une vidéo populaire peut coûter plus que tout le reste | Service spécialisé, durée et qualité limitées, plafond de dépense |
| Contenus illicites | Responsabilité légale, retrait des magasins d'applications | Modération avant ouverture publique |
| Données personnelles | Sanctions, perte de confiance | Export et suppression déjà faits ; politique de confidentialité et déclaration auprès de l'autorité de votre pays (au Burkina Faso : CIL, puis ARCOD ; nouvelle loi n° 037-2026/ALP, texte officiel à lire avec le juriste) à faire valider par un juriste |
| Mineurs | Âge déclaré, non vérifié | 18 ans minimum ; règles renforcées selon les pays |
| Nom « VELORA » | Peut être déjà déposé | Recherche d'antériorité (OAPI, EUIPO, OMPI) **avant** d'investir dans la marque |
| Chiffrement des messages | Très difficile à bien faire | Ne rien promettre avant un audit |
| Base vide au lancement | Les membres ne reviennent pas | Commencer par une communauté précise |

### Paiements

Manuel (Orange Money, Moov Money) : demande → acceptation → `awaiting_payment` → le membre donne le numéro de transaction →
l'administrateur vérifie sur son téléphone → publicité en ligne. Réglages dans `/moderation/paiements`.
Les administrateurs reçoivent une notification à la demande et à la déclaration du paiement (`private.alert_admins`).

Automatique, à faire avec un prestataire agréé (RCCM et IFU nécessaires) : une table des paiements, un état « à payer » entre la demande et la
validation, et une adresse appelée par le prestataire qui vérifie sa signature. Seule cette adresse confirme un paiement, jamais le
navigateur. La clé secrète du prestataire reste dans Vercel. Hébergement Vercel payant obligatoire avant tout encaissement.

Badge : payant, valable un an (`badge_price`, réglé au même endroit ; vide = demandes fermées). Même paiement (`ad_payments.verification_id`), une seule
validation : preuves et argent ensemble. `public.end_badges()` (pg_cron, chaque heure) retire les badges finis et envoie un rappel 15 jours avant.

### Options des publications et réglages

- Partage : `is_share` + `shared_post_id` (toujours l'original) ou `link_*` (titre copié depuis `public.news`). `original(posts)` relit
  l'original avec les droits du lecteur : il disparaît du partage dès qu'il n'est plus visible.
- Corbeille : `trashed_at`, 4e paramètre de `private.can_view()`. Chaque nuit, pg_cron `corbeille-vider` appelle la fonction Supabase `push`
  avec `{purge: true}` : elle efface les photos, puis les lignes de plus de 30 jours.
- Réglages : colonnes de `profile_private` (`src/lib/settings.ts`). L'affichage est recopié dans le cookie `velora-affichage` à la connexion.
- Appareils : `my_devices()` et `disconnect_device()` lisent `auth.sessions`. Le vrai navigateur est transmis à Supabase par
  `src/lib/supabase/server.ts` et `src/proxy.ts`. Supprimer une session supprime ses notifications (`push_subscriptions.session_id`).

### Aide et assistant

`/aide` est ouverte à tous : questions fréquentes (`src/lib/help.ts`), contact WhatsApp et téléphone, assistant pour les membres.
L'aide instantanée (`src/lib/help-search.ts`) cherche dans ces réponses, sur l'appareil, sans IA ni envoi.
L'assistant (`src/lib/assistant.ts`) utilise ces mêmes réponses comme seule source. Il passe par Vercel AI Gateway, où le site
s'identifie avec le jeton OIDC de Vercel : aucune clé. Il s'affiche seulement si un essai réel a réussi depuis moins de dix minutes.
Coût maîtrisé par `use_assistant()` (15 questions par heure et par membre, 500 par jour au total) et par le crédit AI Gateway.
Hors de Vercel : `AI_GATEWAY_API_KEY` ; `AI_GATEWAY_URL` sert aux tests, avec un faux service.

### Limites techniques connues

- La page des notifications montre les 50 plus récentes. Alertes du téléphone : trigger `notifications_push` → `pg_net` → fonction Supabase
  `push` (code partagé dans `private.push_config`, clés VAPID créées au premier appel) → service du navigateur → `public/sw.js`.
  Textes communs dans `supabase/functions/push/message.ts` ; redéployer la fonction après toute modification.
- Le modérateur ne voit que les contenus signalés. Un contenu retiré est masqué, pas effacé, et peut être rétabli.
- Les rôles s'attribuent seulement dans Supabase (table `user_roles`). Le compte administrateur n'a pas encore de double vérification.
- Une photo de profil appartient à un espace public : la suspension masque le profil, pas l'adresse directe de l'image.
- Une photo déjà affichée reste jusqu'à 7 jours dans la mémoire du téléphone qui l'a vue.
- Une photo envoyée dont la publication échoue reste dans le stockage : un nettoyage automatique est à prévoir.
- La politique CSP est dans `src/proxy.ts`, avec un « nonce » par page : un script injecté ne s'exécute pas. Toute page doit donc rester dynamique.
- Liens écrits par un membre : toujours `linkThrough()` ; `/lien` montre le vrai nom du site et ne redirige jamais seule vers l'extérieur.
- Mots de passe volés : `src/lib/breached.ts` (Have I Been Pwned, 5 caractères de l'empreinte).
- Anti-robot : `components/captcha.tsx` s'affiche si `TURNSTILE_SITE_KEY` est réglée ; Supabase vérifie la preuve (actif en ligne depuis le 23 décembre 2026). Pare-feu Vercel « Bot Protection » en plus.
- Produits interdits : `private.forbidden_level()` (`block` refusé, `check` caché jusqu'à la décision). Ajouter un mot = nouvelle migration et un test dans `forbidden.test.ts`. Les messages privés ne sont pas analysés.
- « Des millions d'utilisateurs » demandera un fil précalculé, un cache et des copies de lecture. Le modèle de données le permet, mais aucun test de charge n'a été fait.

## 6. Coûts (décembre 2026, à vérifier sur les pages officielles)

| Étape | Vercel | Supabase | Total mensuel |
| --- | --- | --- | --- |
| Essais entre proches | Gratuit, **usage non commercial seulement** | Gratuit : 500 Mo de base, **mise en pause après 1 semaine sans activité** | 0 $ |
| Lancement | Pro : 20 $ | Pro : 25 $ | environ 45 $, plus le nom de domaine et les e-mails |
| Avec vidéo | — | — | Un réel d'une minute pèse environ 7 Mo, envoyés à chaque lecture. Surveiller le stockage et le trafic dans Supabase |

Sources : [Supabase](https://supabase.com/pricing), [Vercel Hobby](https://vercel.com/docs/plans/hobby),
[Vercel tarifs](https://vercel.com/pricing).

## Actualités

- `private.news_ask()` puis `private.news_read()` tournent toutes les 15 minutes (`pg_cron`, `pg_net`) et lisent la liste publique d'articles de GDELT.
- `public.news_import()` ne garde que le titre, l'adresse, le média et la date, pour les médias de `private.news_media`. Un titre reste trois jours.
- Pour retirer un média qui le demande : supprimer sa ligne dans `private.news_media` et ses titres dans `public.news`, par une migration.

## Application Play Store

`/?app=play` pose un cookie lu par `isStoreApp()` : prix et paiement des publicités sont cachés, et refusés par les Server Actions.

## Réels, stories et nettoyage

- La vidéo est coupée à 60 secondes et réduite dans le téléphone (`src/lib/video.ts`, WebCodecs par `mediabunny`), sans position GPS. 25 Mo et 10 vidéos par jour au plus.
- `/media/…?video` vérifie le droit de voir puis redirige vers une adresse Supabase valable une heure : la vidéo ne passe jamais par Vercel.
- Chaque nuit, `{purge: true}` vide la corbeille, efface les stories passées et les fichiers sans utilité (`media_cleanup`). **Toute nouvelle table qui utilise « post-media » ou « post-videos » doit y être ajoutée**, sinon ses fichiers seraient effacés.

## Images des actualités

- Après chaque lecture des titres, la fonction « push » reçoit `{images: true}` et cherche dans les fichiers publics de GDELT l'image que le média prévoit pour les partages. Seule son adresse est gardée.
- `/actualites/image` prépare une petite vignette ; le média ne voit pas les membres.
- Retirer les images d'un média : `update private.news_media set images = false where domain = '…'`, puis `update public.news set image = null where source = '…'`.
