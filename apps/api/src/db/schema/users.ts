import { sql } from 'drizzle-orm';
import { check, pgTable, text, timestamp, unique, uuid } from 'drizzle-orm/pg-core';

export const users = pgTable(
  'users',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    email: text('email').notNull(),
    passwordHash: text('password_hash').notNull(),
    displayName: text('display_name'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true })
      .notNull()
      .defaultNow()
      .$onUpdate(() => new Date()),
  },
  (table) => [
    unique('users_email_unique').on(table.email),
    // Emails are normalized to lowercase by the application; the database enforces it.
    check('users_email_lowercase_check', sql`${table.email} = lower(${table.email})`),
    check('users_email_length_check', sql`char_length(${table.email}) between 3 and 254`),
  ],
);

export type UserRecord = typeof users.$inferSelect;
