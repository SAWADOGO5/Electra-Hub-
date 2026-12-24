# VELORA : règles du projet

- Le propriétaire débute et travaille sur un téléphone Android : lui répondre en français simple, avec des étapes précises.
- Ne jamais présenter comme disponible une fonction qui ne l'est pas ; pas de fausses données ni de faux membres.
- Ne jamais demander ni écrire de clé secrète. L'application n'utilise que la clé *publishable* de Supabase.

## Code
- Next.js 16 (App Router), React 19, TypeScript strict, Tailwind 4, Supabase. Interface en français.
- `src/app` pages · `src/actions` modifications (Server Actions) · `src/lib/queries.ts` lectures · `src/components` interface.
- Toute action : `requireMember()`, validation Zod, puis Supabase au nom du membre. Erreurs affichées via `friendlyError()`.
- Une redirection dont la condition change (ex. profil complété) exige `revalidatePath("/", "layout")` avant `redirect()`, sinon boucle dans le navigateur.
- Une fonction appelée par un composant serveur ne doit pas vivre dans un fichier `"use client"` (voir `button-class.ts`).
- Nouvelle donnée collectée ou nouveau prestataire : mettre à jour `/confidentialite` et la date dans `components/legal/legal.tsx`.
- Couleurs : utiliser les jetons (`text-muted`, `bg-surface`…) ; thème clair (blanc et bleu) par défaut, mode sombre (noir et or) au choix ; `.sombre` garde un écran noir dans les deux.
- Couleurs variées : les pierres de `components/ui/gems.ts`. Badge vérifié toujours vert (`VerifiedBadge`). Réactions : `components/posts/reactions.ts`, `lib/validation.ts` et le type PostgreSQL doivent rester identiques.

## Base de données
- La sécurité est dans PostgreSQL (`supabase/migrations`), pas dans l'écran. Toute table : RLS + droits explicites + test dans `tests/integration`.
- Ne jamais modifier une migration déjà appliquée en ligne : en créer une nouvelle.
- Modération : tout passe par les fonctions `moderation_*` et `moderate`, qui vérifient le rôle ; un modérateur ne lit que les contenus signalés.
- Nouvelle table qui utilise « post-media » ou « post-videos » : l'ajouter à `media_cleanup`, sinon ses fichiers sont effacés la nuit.
- Pages (`pages`) : `posts.page_id` dit au nom de quelle page ; `author_id` reste le propriétaire. À l'écran, signer avec `signature()` (`lib/pages.ts`). Une publication de page est toujours publique.
- `private.can_view()` est l'unique règle de visibilité d'une publication.

## Vérifier avant d'envoyer
`npm run lint && npm run typecheck && npm test`, puis `npm run test:integration` et `npm run test:e2e` (Supabase local requis).
