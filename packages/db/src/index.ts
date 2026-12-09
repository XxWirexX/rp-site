import { drizzle, type NodePgDatabase } from 'drizzle-orm/node-postgres';
import pg from 'pg';
import * as schema from './schema/index.js';

export * from './schema/index.js';
export { schema };

export type Database = NodePgDatabase<typeof schema>;

/** Crée un pool Postgres et le client Drizzle typé avec le schéma de Kataru. */
export function createDatabase(url: string): { db: Database; pool: pg.Pool } {
  const pool = new pg.Pool({ connectionString: url });
  return { db: drizzle(pool, { schema }), pool };
}
