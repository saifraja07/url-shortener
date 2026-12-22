import { drizzle } from 'drizzle-orm/postgres-js';
import type { PgDatabase, PgQueryResultHKT } from 'drizzle-orm/pg-core';
import postgres from 'postgres';
import * as schema from './schema';

/** Driver-agnostic Drizzle handle, so repositories run on postgres.js and on PGlite in tests. */
export type Database = PgDatabase<PgQueryResultHKT, typeof schema>;

export interface DatabaseHandle {
  db: Database;
  close: () => Promise<unknown>;
}

/**
 * Creates a request-scoped database handle.
 *
 * Workers must not share connections across requests, so every request gets its own
 * client. Hyperdrive provides the actual connection pooling close to the database.
 */
export function createDatabase(connectionString: string): DatabaseHandle {
  const sql = postgres(connectionString, {
    max: 5,
    fetch_types: false,
    prepare: false,
    connect_timeout: 10,
  });

  return { db: drizzle(sql, { schema }), close: () => sql.end({ timeout: 5 }) };
}
