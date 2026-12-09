/**
 * Applique les migrations SQL de `migrations/` (production).
 *
 * Lancé par le service "migrate" du docker-compose.yml avant chaque démarrage
 * de l'API. N'utilise que drizzle-orm et pg (dépendances de production), donc
 * il tourne dans l'image de l'API, qui est reconstruite à chaque déploiement.
 * En dev, on garde `pnpm db:migrate` (drizzle-kit) : les deux partagent le même
 * registre des migrations appliquées (table drizzle.__drizzle_migrations).
 */
import { fileURLToPath } from 'node:url';
import { migrate } from 'drizzle-orm/node-postgres/migrator';
import { createDatabase } from './index.js';

const url = process.env.DATABASE_URL;
if (!url) {
  console.error('DATABASE_URL manquante');
  process.exit(1);
}

const migrationsFolder = fileURLToPath(new URL('../migrations', import.meta.url));
const { db, pool } = createDatabase(url);
try {
  await migrate(db, { migrationsFolder });
  console.log(`Migrations appliquées depuis ${migrationsFolder}`);
} finally {
  await pool.end();
}
