function pad(value: number): string {
  return String(value).padStart(2, '0');
}

/** ISO timestamp -> the "YYYY-MM-DDTHH:mm" local-time string a datetime-local input expects. */
export function toDateTimeLocalValue(isoTimestamp: string | null): string {
  if (isoTimestamp === null) return '';
  const date = new Date(isoTimestamp);
  return `${String(date.getFullYear())}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

/** A datetime-local value (interpreted in the user's time zone) -> ISO timestamp. */
export function fromDateTimeLocalValue(value: string): string {
  return new Date(value).toISOString();
}
