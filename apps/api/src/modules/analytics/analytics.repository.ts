import { and, asc, between, count, desc, eq, gte, sql } from 'drizzle-orm';
import type { PgColumn } from 'drizzle-orm/pg-core';
import { ANALYTICS_BREAKDOWN_LIMIT, type BreakdownItem } from '@url-shortener/shared';
import type { Database } from '../../db/client';
import { clickEvents, dailyUrlStats } from '../../db/schema';
import type { ClickEvent } from './click-event';
import { utcDateString } from './date-range';

/**
 * Stores a click and bumps that day's counter in ONE transaction, so the daily aggregates can
 * never disagree with the raw events. The day comes from the same instant as the event.
 */
export async function insertClickWithDailyStat(db: Database, click: ClickEvent): Promise<void> {
  await db.transaction(async (tx) => {
    await tx.insert(clickEvents).values({
      urlId: click.urlId,
      clickedAt: click.clickedAt,
      referrer: click.referrer,
      deviceCategory: click.deviceCategory,
      browser: click.browser,
      operatingSystem: click.operatingSystem,
      countryCode: click.countryCode,
    });

    await tx
      .insert(dailyUrlStats)
      .values({ urlId: click.urlId, statDate: utcDateString(click.clickedAt), clickCount: 1 })
      .onConflictDoUpdate({
        target: [dailyUrlStats.urlId, dailyUrlStats.statDate],
        set: { clickCount: sql`${dailyUrlStats.clickCount} + 1`, updatedAt: sql`now()` },
      });
  });
}

export async function sumAllTimeClicks(db: Database, urlId: string): Promise<number> {
  const [row] = await db
    .select({ total: sql<number>`coalesce(sum(${dailyUrlStats.clickCount}), 0)`.mapWith(Number) })
    .from(dailyUrlStats)
    .where(eq(dailyUrlStats.urlId, urlId));
  return row?.total ?? 0;
}

export async function selectDailyClicks(
  db: Database,
  urlId: string,
  fromDate: string,
  toDate: string,
): Promise<{ date: string; clicks: number }[]> {
  const rows = await db
    .select({ date: dailyUrlStats.statDate, clicks: dailyUrlStats.clickCount })
    .from(dailyUrlStats)
    .where(and(eq(dailyUrlStats.urlId, urlId), between(dailyUrlStats.statDate, fromDate, toDate)))
    .orderBy(asc(dailyUrlStats.statDate));
  return rows;
}

export type BreakdownDimension =
  'deviceCategory' | 'browser' | 'operatingSystem' | 'referrer' | 'countryCode';

const DIMENSION_COLUMNS: Record<BreakdownDimension, PgColumn> = {
  deviceCategory: clickEvents.deviceCategory,
  browser: clickEvents.browser,
  operatingSystem: clickEvents.operatingSystem,
  referrer: clickEvents.referrer,
  countryCode: clickEvents.countryCode,
};

/** Top values of one dimension since an instant. A null label groups every "unknown" click. */
export async function selectBreakdown(
  db: Database,
  urlId: string,
  since: Date,
  dimension: BreakdownDimension,
): Promise<BreakdownItem[]> {
  const column = DIMENSION_COLUMNS[dimension];
  const rows = await db
    .select({ label: sql<string | null>`${column}`, clicks: count() })
    .from(clickEvents)
    .where(and(eq(clickEvents.urlId, urlId), gte(clickEvents.clickedAt, since)))
    .groupBy(column)
    .orderBy(desc(count()), asc(column))
    .limit(ANALYTICS_BREAKDOWN_LIMIT);

  return rows.map((row) => ({ label: row.label, clicks: row.clicks }));
}
