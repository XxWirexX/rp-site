# Image de production de Kataru, construite par le VPS (deploy.sh → docker compose build).
# Un seul Dockerfile, plusieurs cibles : "api", "web" et "migrate" (voir docker-compose.yml).

# ── Dépendances ───────────────────────────────────────────────────────────────
FROM node:22-alpine AS deps
ENV PNPM_HOME=/pnpm PATH=/pnpm:$PATH TURBO_TELEMETRY_DISABLED=1 CI=1
RUN corepack enable
WORKDIR /app
# Seuls les manifestes d'abord : tant qu'ils ne changent pas, Docker réutilise
# le cache de "pnpm install" et le build est beaucoup plus rapide.
COPY pnpm-lock.yaml pnpm-workspace.yaml package.json ./
COPY apps/api/package.json apps/api/
COPY apps/web/package.json apps/web/
COPY packages/db/package.json packages/db/
COPY packages/shared/package.json packages/shared/
RUN pnpm install --frozen-lockfile

# ── Build de tous les paquets (turbo) ─────────────────────────────────────────
FROM deps AS build
COPY . .
RUN pnpm build
# Copie autonome de l'API avec ses seules dépendances de production
RUN pnpm deploy --legacy --filter @kataru/api --prod /out/api

# ── Migrations (service "migrate", lancé par deploy.sh avant l'app) ───────────
FROM deps AS migrate
COPY packages/db packages/db
WORKDIR /app/packages/db
CMD ["pnpm", "db:migrate"]

# ── API NestJS ────────────────────────────────────────────────────────────────
FROM node:22-alpine AS api
WORKDIR /app
COPY --from=build /out/api ./
ENV NODE_ENV=production API_PORT=3000
USER node
EXPOSE 3000
CMD ["node", "dist/main.js"]

# ── Front React servi par nginx, qui relaie /api vers l'API ───────────────────
FROM nginx:1.29-alpine AS web
COPY deploy/nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/apps/web/dist /usr/share/nginx/html
EXPOSE 80
