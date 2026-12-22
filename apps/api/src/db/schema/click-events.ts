import { sql } from 'drizzle-orm';
import { char, check, index, pgEnum, pgTable, text, timestamp, uuid } from 'drizzle-orm/pg-core';
import { DEVICE_CATEGORIES } from '@url-shortener/shared';
import { urls } from './urls';

export const deviceCategoryEnum = pgEnum('device_category', DEVICE_CATEGORIES);

// Raw IP addresses are intentionally never stored.
export const clickEvents = pgTable(
  'click_events',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    urlId: uuid('url_id')
      .notNull()
      .references(() => urls.id, { onDelete: 'cascade' }),
    clickedAt: timestamp('clicked_at', { withTimezone: true }).notNull().defaultNow(),
    referrer: text('referrer'),
    deviceCategory: deviceCategoryEnum('device_category').notNull().default('unknown'),
    browser: text('browser'),
    operatingSystem: text('operating_system'),
    countryCode: char('country_code', { length: 2 }),
  },
  (table) => [
    index('click_events_url_id_clicked_at_idx').on(table.urlId, table.clickedAt.desc()),
    index('click_events_clicked_at_idx').on(table.clickedAt),
    check('click_events_country_code_check', sql`${table.countryCode} ~ '^[A-Z]{2}$'`),
    check('click_events_referrer_length_check', sql`char_length(${table.referrer}) <= 2048`),
  ],
);
