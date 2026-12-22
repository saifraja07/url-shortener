import { sql } from 'drizzle-orm';
import { boolean, check, index, pgTable, text, timestamp, unique, uuid } from 'drizzle-orm/pg-core';
import { MAX_URL_LENGTH, SHORT_CODE_PATTERN } from '@url-shortener/shared';
import { anonymousSessions } from './anonymous-sessions';
import { users } from './users';

const SHORT_CODE_SQL_PATTERN = sql.raw(`'${SHORT_CODE_PATTERN.source}'`);

export const urls = pgTable(
  'urls',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    shortCode: text('short_code').notNull(),
    originalUrl: text('original_url').notNull(),
    // Exactly one of the two owner columns is set (see urls_single_owner_check).
    ownerUserId: uuid('owner_user_id').references(() => users.id, { onDelete: 'cascade' }),
    ownerAnonymousSessionId: uuid('owner_anonymous_session_id').references(
      () => anonymousSessions.id,
      { onDelete: 'cascade' },
    ),
    isActive: boolean('is_active').notNull().default(true),
    expiresAt: timestamp('expires_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true })
      .notNull()
      .defaultNow()
      .$onUpdate(() => new Date()),
  },
  (table) => [
    unique('urls_short_code_unique').on(table.shortCode),
    index('urls_owner_user_id_created_at_idx')
      .on(table.ownerUserId, table.createdAt.desc())
      .where(sql`${table.ownerUserId} is not null`),
    index('urls_owner_anonymous_session_id_created_at_idx')
      .on(table.ownerAnonymousSessionId, table.createdAt.desc())
      .where(sql`${table.ownerAnonymousSessionId} is not null`),
    check(
      'urls_single_owner_check',
      sql`num_nonnulls(${table.ownerUserId}, ${table.ownerAnonymousSessionId}) = 1`,
    ),
    check('urls_short_code_format_check', sql`${table.shortCode} ~ ${SHORT_CODE_SQL_PATTERN}`),
    check('urls_original_url_scheme_check', sql`${table.originalUrl} ~* '^https?://'`),
    check(
      'urls_original_url_length_check',
      sql`char_length(${table.originalUrl}) <= ${sql.raw(String(MAX_URL_LENGTH))}`,
    ),
  ],
);

export type UrlRecord = typeof urls.$inferSelect;
