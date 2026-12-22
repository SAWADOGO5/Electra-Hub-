# VELORA

**Connect the world. Elevate the experience.**
Réseau social premium, pensé en Afrique et ouvert au monde.

| Document | Contenu |
| --- | --- |
| [docs/INSTALLATION.md](docs/INSTALLATION.md) | Mettre VELORA en ligne depuis un téléphone, étape par étape |
| [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) | Architecture, services, plan, risques et coûts |
| [CLAUDE.md](CLAUDE.md) | Règles de travail sur le code |

## État

Fonctionne et testé : comptes, profils, publications (texte et photos), fil, réactions, commentaires, abonnements,
comptes privés, blocage, signalement, recherche de membres, export et suppression des données.

Pas encore construit : Moments, Shorts, Studio, messagerie, notifications, groupes, espace professionnel, IA,
paiements, tableau de bord d'administration.

## Commandes (sur ordinateur)

```bash
npm install
cp .env.example .env.local    # puis renseigner les valeurs
npm run dev                   # http://localhost:3000
npm run lint && npm run typecheck && npm test
```

Les tests `test:integration` et `test:e2e` exigent un Supabase local (`npx supabase start`, avec Docker). GitHub les
lance à chaque envoi de code (onglet **Actions**).
