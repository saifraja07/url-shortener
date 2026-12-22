import { sql } from 'drizzle-orm';
import { check, date, integer, pgTable, timestamp, unique, uuid } from 'drizzle-orm/pg-core';
import { urls } from './urls';

export const dailyUrlStats = pgTable(
  'daily_url_stats',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    urlId: uuid('url_id')
      .notNull()
      .references(() => urls.id, { onDelete: 'cascade' }),
    // UTC calendar day.
    statDate: date('stat_date', { mode: 'string' }).notNull(),
    clickCount: integer('click_count').notNull().default(0),
    updatedAt: timestamp('updated_at', { withTimezone: true })
      .notNull()
      .defaultNow()
      .$onUpdate(() => new Date()),
  },
  (table) => [
    // Also serves lookups by (url_id, stat_date range) via its leading column.
    unique('daily_url_stats_url_id_stat_date_unique').on(table.urlId, table.statDate),
    check('daily_url_stats_click_count_check', sql`${table.clickCount} >= 0`),
  ],
);
