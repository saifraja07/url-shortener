import type { UrlAnalytics } from '@url-shortener/shared';
import type { Database } from '../../db/client';
import { findPostgresError } from '../../lib/postgres-error';
import {
  insertClickWithDailyStat,
  selectBreakdown,
  selectDailyClicks,
  sumAllTimeClicks,
} from './analytics.repository';
import type { ClickEvent } from './click-event';
import { lastDaysUtc, startOfUtcDay } from './date-range';

export const MAX_RECORD_ATTEMPTS = 2;

/** Postgres class 23 = integrity violations, e.g. the link was deleted a moment ago. Never retried. */
function isPermanentFailure(error: unknown): boolean {
  return findPostgresError(error)?.code.startsWith('23') ?? false;
}

/**
 * Records a click. This runs in the background AFTER the redirect response is sent, and
 * `waitUntil` does not guarantee durable delivery: if the runtime is torn down or the database
 * stays unreachable, the click is lost. Analytics are therefore approximate by design. To
 * limit loss it retries once for transient errors, and it never throws, so a failure can never
 * affect a visitor's redirect. Returns whether the click was stored.
 */
export async function recordClick(db: Database, click: ClickEvent): Promise<boolean> {
  for (let attempt = 1; attempt <= MAX_RECORD_ATTEMPTS; attempt += 1) {
    try {
      await insertClickWithDailyStat(db, click);
      return true;
    } catch (error) {
      if (isPermanentFailure(error) || attempt === MAX_RECORD_ATTEMPTS) {
        console.error('Failed to record click', { urlId: click.urlId, attempt, error });
        return false;
      }
    }
  }
  return false;
}

/** Analytics for ONE link. The caller must already have verified the user owns `urlId`. */
export async function getUrlAnalytics(
  db: Database,
  urlId: string,
  days: number,
  now = new Date(),
): Promise<UrlAnalytics> {
  const dates = lastDaysUtc(days, now);
  const from = dates[0] ?? '';
  const to = dates.at(-1) ?? '';
  const since = startOfUtcDay(from);

  const [totalClicks, dailyRows, devices, browsers, operatingSystems, referrers, countries] =
    await Promise.all([
      sumAllTimeClicks(db, urlId),
      selectDailyClicks(db, urlId, from, to),
      selectBreakdown(db, urlId, since, 'deviceCategory'),
      selectBreakdown(db, urlId, since, 'browser'),
      selectBreakdown(db, urlId, since, 'operatingSystem'),
      selectBreakdown(db, urlId, since, 'referrer'),
      selectBreakdown(db, urlId, since, 'countryCode'),
    ]);

  const clicksByDate = new Map(dailyRows.map((row) => [row.date, row.clicks]));
  const daily = dates.map((date) => ({ date, clicks: clicksByDate.get(date) ?? 0 }));

  return {
    totalClicks,
    range: { days, from, to },
    clicksInRange: daily.reduce((sum, day) => sum + day.clicks, 0),
    daily,
    devices,
    browsers,
    operatingSystems,
    referrers,
    countries,
  };
}
