import { sql } from 'drizzle-orm';
import { check, index, pgTable, text, timestamp, unique, uuid } from 'drizzle-orm/pg-core';
import { DEFAULT_DEVICE_LABEL, DEVICE_LABEL_MAX_LENGTH } from '@url-shortener/shared';
import { users } from './users';

export const authSessions = pgTable(
  'auth_sessions',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    // SHA-256 hash of the opaque session token. The raw token only lives in the cookie.
    tokenHash: text('token_hash').notNull(),
    // A coarse, human-readable description such as "Chrome on macOS". The raw User-Agent and
    // the IP address are never stored.
    deviceLabel: text('device_label').notNull().default(DEFAULT_DEVICE_LABEL),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    lastUsedAt: timestamp('last_used_at', { withTimezone: true }).notNull().defaultNow(),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
  },
  (table) => [
    unique('auth_sessions_token_hash_unique').on(table.tokenHash),
    index('auth_sessions_user_id_idx').on(table.userId),
    index('auth_sessions_expires_at_idx').on(table.expiresAt),
    check(
      'auth_sessions_device_label_length_check',
      sql`char_length(${table.deviceLabel}) <= ${sql.raw(String(DEVICE_LABEL_MAX_LENGTH))}`,
    ),
    check(
      'auth_sessions_expiry_after_creation_check',
      sql`${table.expiresAt} > ${table.createdAt}`,
    ),
  ],
);
