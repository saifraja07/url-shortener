const regionNames = new Intl.DisplayNames(['en'], { type: 'region' });

/** "DE" -> "Germany". Falls back to the raw code if the runtime does not know it. */
export function formatCountry(code: string): string {
  try {
    return regionNames.of(code) ?? code;
  } catch {
    return code;
  }
}

/** A UTC calendar day (YYYY-MM-DD) as a short label such as "Dec 3". */
export function formatUtcDay(date: string): string {
  return new Date(`${date}T00:00:00Z`).toLocaleDateString(undefined, {
    month: 'short',
    day: 'numeric',
    timeZone: 'UTC',
  });
}
