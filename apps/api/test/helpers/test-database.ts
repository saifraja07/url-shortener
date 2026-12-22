import { PGlite } from '@electric-sql/pglite';
import { drizzle } from 'drizzle-orm/pglite';
import { migrate } from 'drizzle-orm/pglite/migrator';
import { resolve } from 'node:path';
import * as schema from '../../src/db/schema';

const MIGRATIONS_FOLDER = resolve(import.meta.dirname, '../../drizzle');

/** Starts an in-process PostgreSQL and applies the real, committed migrations to it. */
export async function createTestDatabase() {
  const client = new PGlite();
  const db = drizzle(client, { schema });
  await migrate(db, { migrationsFolder: MIGRATIONS_FOLDER });

  return {
    db,
    resetData: async () => {
      await client.exec(
        'truncate table click_events, daily_url_stats, urls, auth_sessions, anonymous_sessions, users cascade',
      );
    },
    close: () => client.close(),
  };
}

export type TestDatabase = Awaited<ReturnType<typeof createTestDatabase>>['db'];
