# Mettre VELORA en ligne depuis un téléphone Android

Utilisez **Chrome**. Si un site s'affiche mal : menu **⋮** → cochez **Version pour ordinateur**.

> Ne partagez jamais un mot de passe ni une clé « secret » ou « service_role », même avec Claude.

## Étape 1 : la base de données (Supabase)

> **Déjà fait** le 22 décembre 2026 : projet `velora`, région Paris, tables installées. Passez à l'étape 2.
> Ne relancez pas le SQL. La suite sert seulement à recréer une base neuve.

1. Ouvrez <https://supabase.com/dashboard> et connectez-vous.
2. **New project** → nom `velora` → **Generate a password** (gardez-le dans un gestionnaire de mots de passe) →
   région **West EU (Paris)** → **Create new project**. Attendez environ deux minutes.
3. Dans le menu de gauche, **SQL Editor**. Sur GitHub, ouvrez `supabase/migrations/20261222164934_core.sql`,
   copiez **tout** le contenu, collez-le dans l'éditeur, puis **Run**. Le résultat attendu est
   « Success. No rows returned ». À faire une seule fois.

## Étape 2 : l'adresse du site dans Supabase

**Authentication** → **URL Configuration** :

- **Site URL** : l'adresse de votre site, par exemple `https://velora.vercel.app`
- **Redirect URLs** → **Add URL** : la même adresse suivie de `/**`

Sans cette étape, les liens reçus par e-mail mènent au mauvais endroit.

## Étape 3 : le site (Vercel)

1. Sur <https://vercel.com>, **Add New** → **Project** → importez le dépôt GitHub `Electra-Hub-`.
2. Ouvrez **Environment Variables** et ajoutez :

   | Nom | Où trouver la valeur |
   | --- | --- |
   | `NEXT_PUBLIC_SUPABASE_URL` | Supabase → bouton **Connect** → Project URL |
   | `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Même endroit → clé qui commence par `sb_publishable_` |
   | `NEXT_PUBLIC_SITE_URL` | L'adresse de votre site, sans `/` à la fin |

3. **Deploy**.

**Important :** si vous ajoutez ou changez une variable plus tard, elle n'agit qu'après un nouveau déploiement :
**Deployments** → **⋯** → **Redeploy**. Une page « Encore une étape » signifie que les variables manquent.

## Étape 4 : essayer

1. Créez un compte avec **l'adresse e-mail de votre compte Supabase**. Sans service d'e-mail, Supabase n'écrit qu'aux
   membres de votre équipe, et seulement 2 e-mails par heure.
2. Ouvrez le lien reçu dans le même navigateur, complétez votre profil, puis publiez.
3. Pour installer VELORA : Chrome → **⋮** → **Ajouter à l'écran d'accueil**.

## Étape 5 : avant d'inviter d'autres personnes

1. **E-mails** : Supabase → **Authentication** → **Emails** → **SMTP Settings** → **Enable custom SMTP**.
   - *Petit essai, sans nom de domaine* : une adresse Gmail réservée à VELORA, validation en deux étapes activée, puis un
     « mot de passe d'application ». Host `smtp.gmail.com`, port `465`, username = l'adresse Gmail complète.
   - *Lancement* : un nom de domaine et un service comme Brevo ou Resend.
   - Le mot de passe se colle uniquement dans Supabase. Supabase limite d'abord à 30 e-mails par heure (**Rate Limits**).
   - Ajoutez ensuite ce prestataire à la page `/confidentialite`.
2. Dans **Emails → Templates**, collez `supabase/templates/confirmation.html` dans « Confirm signup » et
   `supabase/templates/recovery.html` dans « Reset password ». Les liens marcheront alors sur n'importe quel appareil.
3. **Authentication** → **Sign In / Providers** → **Email** : longueur minimale du mot de passe à **10**.
4. Rédigez les conditions d'utilisation et la politique de confidentialité avec un juriste.

## « Je ne suis pas un robot » (Cloudflare Turnstile, gratuit)

L'ordre compte : activé dans Supabase avant le site, il bloquerait toutes les connexions.

1. Sur dash.cloudflare.com, créez un compte, puis **Turnstile** → **Add widget**. Nom : `VELORA`. Hostname : l'adresse du site,
   sans `https://`. Mode : **Managed**. Vous obtenez une **Site Key** (publique) et une **Secret Key**.
2. Vercel → **Settings** → **Environment Variables** : `TURNSTILE_SITE_KEY` = la Site Key. Puis **Redeploy**.
3. Vérifiez que la case s'affiche sur la page de connexion.
4. Supabase → **Authentication** → **Attack Protection** → **Enable CAPTCHA protection** → **Turnstile**, collez la Secret Key, **Save**.
   La Secret Key ne se colle nulle part ailleurs.
5. Essayez de vous connecter. En cas de blocage, désactivez l'option de l'étape 4 : tout refonctionne aussitôt.

## En cas de problème

| Ce que vous voyez | Que faire |
| --- | --- |
| « Encore une étape » | Variables manquantes dans Vercel (étape 3), puis **Redeploy** |
| « Une erreur est survenue » partout | Le SQL de l'étape 1 n'a pas été exécuté, ou le projet Supabase est en pause (**Restore**) |
| Aucun e-mail reçu | Regardez les indésirables, puis l'étape 4, point 1 |
| Le lien de l'e-mail mène à `localhost` | `NEXT_PUBLIC_SITE_URL` et l'étape 2 |

## Notifications du téléphone

Déjà en place pour le projet « velora ». Pour un nouveau projet Supabase :

1. Déployer la fonction `supabase/functions/push`, avec la vérification JWT désactivée : elle contrôle elle-même le code partagé avec la base.
2. Dans l'éditeur SQL : `update private.push_config set function_url = 'https://<projet>.supabase.co/functions/v1/push'; select private.push_call('{}');`

La fonction crée ses clés au premier appel. Il n'y a aucune clé à copier.
