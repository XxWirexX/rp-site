# Kataru

Plateforme web de RP textuel adaptable à n'importe quel univers.

- [docs/IDEAS.md](docs/IDEAS.md) : toutes les idées, par thème, et les décisions prises
- [docs/ROADMAP.md](docs/ROADMAP.md) : priorisation MVP, V2, plus tard
- [docs/STACK.md](docs/STACK.md) : stack technique et pourquoi

## Structure

```
apps/api         API NestJS (un module par fonctionnalité)
apps/web         Interface React + Vite + Tailwind
packages/db      Schéma Postgres et migrations (Drizzle)
packages/shared  Schémas Zod et types partagés entre api et web
```

## Lancer le projet en local

Prérequis : Node 22+, pnpm (`corepack enable`), Docker.

```bash
pnpm install
cp .env.example .env
pnpm db:up        # démarre Postgres et Redis dans Docker (compose.dev.yml)
pnpm db:migrate   # crée les tables
pnpm dev          # lance api (port 3000) et web (port 5173)
```

Ouvre http://localhost:5173 : la page affiche l'état de l'API et de la base, et permet de créer un compte.

### Activer la connexion Discord (facultatif)

1. Crée une application sur https://discord.com/developers/applications.
2. Onglet **OAuth2** : copie le *Client ID* et le *Client Secret* dans `.env` (`DISCORD_CLIENT_ID`, `DISCORD_CLIENT_SECRET`).
3. Toujours dans OAuth2, ajoute la redirection `http://localhost:5173/api/auth/discord/callback`.
4. Relance l'API : le bouton « Continuer avec Discord » apparaît.

Sans ces deux valeurs, tout marche sauf Discord (le bouton est masqué).

En production, mets `DISCORD_CLIENT_ID`, `DISCORD_CLIENT_SECRET` et
`DISCORD_REDIRECT_URI=https://kataru.wireredblue.xyz/api/auth/discord/callback` dans le `.env`
du serveur, et ajoute cette même URL dans l'application Discord.

## Commandes utiles

| Commande | Effet |
|---|---|
| `pnpm dev` | Tout lancer en mode développement (rechargement auto) |
| `pnpm build` | Compiler tous les paquets |
| `pnpm typecheck` | Vérifier les types partout |
| `pnpm db:generate` | Générer une migration après avoir modifié `packages/db/src/schema` |
| `pnpm db:migrate` | Appliquer les migrations |
| `pnpm db:down` | Arrêter Postgres et Redis |

## Déploiement

Chaque push sur `main` déploie automatiquement sur le VPS (https://kataru.wireredblue.xyz) :

1. `.github/workflows/deploy.yml` se connecte au serveur en SSH (secrets `VPS_HOST`, `VPS_USER`, `VPS_SSH_KEY`).
2. Le serveur lance `~/infra/deploy/deploy.sh kataru` : `git pull`, `docker compose build`,
   les migrations (service `migrate`), puis `docker compose up -d`.

`docker-compose.yml` décrit la production, `Dockerfile` construit les images :

| Service | Rôle |
|---|---|
| `web` (conteneur `kataru`, port 80) | nginx : sert le front et relaie `/api` et `/socket.io` vers l'API. Seul conteneur exposé à Traefik |
| `api` | NestJS, port 3000, privé |
| `db` | Postgres 17, privé, données dans le volume `db_data` |
| `migrate` | applique les migrations (`packages/db/src/migrate.ts`) avant chaque redémarrage, avec l'image de l'API |

Mot de passe de la base : `POSTGRES_PASSWORD` dans le `.env` du serveur (`~/projects/kataru/.env`).

Tester la prod en local : `docker network create proxy` une fois, puis
`docker compose build && docker compose run --rm migrate && docker compose up -d`.

## NestJS en 2 minutes

Le module `apps/api/src/health` sert d'exemple à recopier pour chaque nouvelle fonctionnalité :

- **Module** (`health.module.ts`) : la boîte qui regroupe une fonctionnalité. Il déclare ses contrôleurs et ses services, et il est importé dans `app.module.ts`.
- **Contrôleur** (`health.controller.ts`) : les routes HTTP (`@Get()`, `@Post()`…). Il ne contient pas de logique, il appelle un service.
- **Service** (`health.service.ts`) : la logique métier. Marqué `@Injectable()`, il est créé par Nest et **injecté** dans le constructeur de ceux qui en ont besoin.
- **Injection de dépendances** : on ne fait jamais `new HealthService()`. On le demande dans un constructeur et Nest le fournit. C'est comme ça que la base de données arrive dans les services (`@Inject(DATABASE) db: Database`).

Le module `auth` ajoute quatre notions de plus :

- **exports / imports entre modules** : `UsersModule` exporte `UsersService`, `AuthModule` importe `UsersModule` et peut donc s'en servir.
- **Guard** (`auth/auth.guard.ts`) : s'exécute avant chaque route et décide si la requête passe. Il est global : **toute route exige d'être connecté**, sauf celles marquées `@Public()`.
- **Pipe** (`common/zod-validation.pipe.ts`) : valide le corps d'une requête avec un schéma Zod de `@kataru/shared` avant qu'il arrive au contrôleur (400 sinon).
- **Décorateurs maison** : `@Public()` pose une étiquette lue par le guard, `@CurrentUser()` donne le joueur connecté dans un contrôleur.

Ajouter une fonctionnalité = créer un dossier `src/<feature>/` avec son module, son contrôleur et son service, puis l'importer dans `AppModule`.
