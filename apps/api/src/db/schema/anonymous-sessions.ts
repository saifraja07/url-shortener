import { sql } from 'drizzle-orm';
import { check, index, pgTable, text, timestamp, unique, uuid } from 'drizzle-orm/pg-core';
import { users } from './users';

export const anonymousSessions = pgTable(
  'anonymous_sessions',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    // SHA-256 hash of the guest token. The raw token only lives in the cookie.
    tokenHash: text('token_hash').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    lastSeenAt: timestamp('last_seen_at', { withTimezone: true }).notNull().defaultNow(),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
    // Set once the session has been claimed by a registered user. A claimed session is dead.
    claimedAt: timestamp('claimed_at', { withTimezone: true }),
    claimedByUserId: uuid('claimed_by_user_id').references(() => users.id, {
      onDelete: 'set null',
    }),
  },
  (table) => [
    unique('anonymous_sessions_token_hash_unique').on(table.tokenHash),
    index('anonymous_sessions_expires_at_idx').on(table.expiresAt),
    index('anonymous_sessions_claimed_by_user_id_idx')
      .on(table.claimedByUserId)
      .where(sql`${table.claimedByUserId} is not null`),
    // The claiming user may later be deleted (set null), but a claimer always implies claimed_at.
    check(
      'anonymous_sessions_claim_consistency_check',
      sql`${table.claimedByUserId} is null or ${table.claimedAt} is not null`,
    ),
    check(
      'anonymous_sessions_expiry_after_creation_check',
      sql`${table.expiresAt} > ${table.createdAt}`,
    ),
  ],
);
