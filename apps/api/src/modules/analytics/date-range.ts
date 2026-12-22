const MILLISECONDS_PER_DAY = 24 * 60 * 60 * 1000;

/** The UTC calendar day of an instant, as YYYY-MM-DD. */
export function utcDateString(date: Date): string {
  return date.toISOString().slice(0, 10);
}

/** The last `days` UTC days ending today (inclusive), oldest first. */
export function lastDaysUtc(days: number, now: Date): string[] {
  const todayStart = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
  return Array.from({ length: days }, (_, index) =>
    utcDateString(new Date(todayStart - (days - 1 - index) * MILLISECONDS_PER_DAY)),
  );
}

/** The first instant (UTC) of a YYYY-MM-DD day. */
export function startOfUtcDay(date: string): Date {
  return new Date(`${date}T00:00:00.000Z`);
}
