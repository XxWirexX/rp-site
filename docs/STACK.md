# Kataru : proposition de stack technique

> Objectif fixé par Wire : une stack **modulaire**, parce qu'on va ajouter les fonctionnalités une par une après le MVP (économie, combat, factions, IA…).
> C'est une proposition à valider avant d'écrire la première ligne de code.

## En une phrase

Un **monorepo TypeScript** avec un backend **NestJS** découpé en modules (un module par fonctionnalité), une base **PostgreSQL**, un frontend **React** séparé, et des **schémas partagés** entre les deux.

## Vue d'ensemble

```
rp-site/
├── apps/
│   ├── api/          NestJS : l'API, le temps réel, les tâches de fond
│   └── web/          React (Vite) : l'interface, installable en PWA plus tard
├── packages/
│   ├── shared/       Types et schémas de validation (Zod) communs à api et web
│   ├── db/           Schéma de la base et migrations (Drizzle)
│   └── ui/           Composants d'interface réutilisables
└── docs/             IDEAS.md, ROADMAP.md, STACK.md
```

## Les choix et pourquoi

| Brique | Choix | Pourquoi |
|---|---|---|
| Langage | **TypeScript** partout | Un seul langage du front au back, types partagés, énorme écosystème, facile à trouver de l'aide |
| Monorepo | **pnpm workspaces + Turborepo** | Front, back et code partagé dans un seul repo, builds rapides, chaque paquet reste indépendant |
| Backend | **NestJS** | Son architecture *est* modulaire : chaque fonctionnalité (Personnages, Scènes, Économie, Combat…) devient un module isolé avec ses routes, sa logique et ses données. Ajouter une feature = ajouter un module |
| Base de données | **PostgreSQL** | Fiable, relationnel (persos, lieux, factions sont très liés) et colonnes **JSONB** pour les champs de fiche définis par le MJ (le cœur « adaptable à tout univers ») |
| Accès base | **Drizzle ORM** | Léger, typé, migrations simples, proche du SQL |
| Temps réel | **WebSockets (Socket.IO via NestJS)** | Scènes hybrides : les posts, la présence et l'indicateur de frappe passent en direct, tandis que le fil persistant en base sert le RP asynchrone |
| Tâches de fond | **Redis + BullMQ** | Emails, notifications, relances, et plus tard les appels IA, sans bloquer l'app |
| Frontend | **React + Vite + TanStack Router / Query** | Interface type application (pas un site vitrine), rapide, PWA facile ensuite |
| Style | **Tailwind CSS** + composants maison dans `packages/ui` | Rapide à itérer, thèmes par univers faciles (couleurs, polices) |
| Validation | **Zod** dans `packages/shared` | Le même schéma valide le formulaire côté front et la requête côté back |
| Auth | Email + **Discord OAuth** | Discord OAuth facilite la migration des joueurs existants |
| Fichiers | Stockage **S3-compatible** (ex. Cloudflare R2) | Avatars, images de lieux, cartes |
| Recherche | **Postgres full-text** au début, Meilisearch plus tard si besoin | Rien à installer de plus pour le MVP |
| Dev local | **Docker Compose** (Postgres + Redis) | Une commande pour tout lancer |
| Hébergement | Un VPS ou une plateforme type Railway / Fly.io | Peu coûteux au départ, cohérent avec « gratuit au début » |

## Comment la modularité marche concrètement

- **Un module = une fonctionnalité** côté API (`characters`, `scenes`, `locations`, `recruitment`, puis `economy`, `combat`, `factions`…). Un module ne touche pas aux tables d'un autre : il passe par son service ou par des **événements internes** (ex. `scene.post.created` déclenche la notification et, plus tard, l'XP).
- **Modules activables par univers** : chaque univers a une liste de modules actifs. L'interface n'affiche que ce qui est activé. Un univers « RP pur » reste simple.
- **Champs de fiche dynamiques** : le MJ définit les champs (type, visibilité, contraintes), les valeurs sont stockées en JSONB et validées à partir de cette définition. Aucune migration de base quand un univers ajoute un attribut.
- **Tout appartient à un univers** dès le MVP, même s'il n'y en a qu'un : le multi-univers sera une ouverture, pas une réécriture.
- **L'IA plus tard** sera un module de plus, branché sur les événements et les tâches de fond, sans toucher au reste.

## Alternatives écartées (pour info)

- **Next.js full-stack** : excellent pour aller vite, mais front et back sont mêlés ; moins net pour une architecture en modules métiers qui va beaucoup grossir.
- **Supabase** : très rapide pour démarrer, mais la logique métier (combat, économie, règles) finit éparpillée entre base et fonctions ; moins modulaire à long terme.
- **Microservices** dès le départ : trop lourd pour un projet qui démarre. Les modules NestJS donnent la séparation sans la complexité, et un module pourra devenir un service à part si un jour c'est nécessaire.
- **Python / Django** ou **Laravel** : solides, mais on perd le partage de types avec le front.

## À confirmer avec Wire

- Ce que tu connais déjà ou veux apprendre (si tu es à l'aise dans un autre langage, ça peut changer le choix).
- Où héberger (budget, préférence).
