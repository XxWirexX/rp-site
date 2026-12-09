import { Global, Inject, Module, type OnApplicationShutdown } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createDatabase } from '@kataru/db';
import type pg from 'pg';

/** Jeton d'injection du client Drizzle : `@Inject(DATABASE) db: Database`. */
export const DATABASE = Symbol('DATABASE');
const POOL = Symbol('PG_POOL');

/**
 * Fournit la connexion Postgres à toute l'application (@Global : pas besoin
 * de réimporter ce module dans chaque module métier).
 */
@Global()
@Module({
  providers: [
    {
      provide: POOL,
      inject: [ConfigService],
      useFactory: (config: ConfigService) =>
        createDatabase(config.getOrThrow<string>('DATABASE_URL')),
    },
    { provide: DATABASE, inject: [POOL], useFactory: (conn: { db: unknown }) => conn.db },
  ],
  exports: [DATABASE],
})
export class DatabaseModule implements OnApplicationShutdown {
  constructor(@Inject(POOL) private readonly conn: { pool: pg.Pool }) {}

  async onApplicationShutdown() {
    await this.conn.pool.end();
  }
}
