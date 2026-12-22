/// <reference types="node" />
import { defineConfig } from 'drizzle-kit';

const databaseUrl = process.env.DATABASE_URL_MIGRATIONS;

if (!databaseUrl) {
  throw new Error('DATABASE_URL_MIGRATIONS is required to run drizzle-kit commands.');
}

export default defineConfig({
  dialect: 'postgresql',
  schema: './src/db/schema/index.ts',
  out: './drizzle',
  dbCredentials: { url: databaseUrl },
  strict: true,
  verbose: true,
});
