import { describe, expect, it } from 'vitest';
import { fromDateTimeLocalValue, toDateTimeLocalValue } from './date-time-local';

describe('datetime-local conversion', () => {
  it('round-trips an instant at minute precision regardless of the time zone', () => {
    const instant = '2099-06-15T13:45:00.000Z';

    expect(fromDateTimeLocalValue(toDateTimeLocalValue(instant))).toBe(instant);
  });

  it('produces the format a datetime-local input requires', () => {
    expect(toDateTimeLocalValue('2099-06-15T13:45:00.000Z')).toMatch(
      /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/,
    );
  });

  it('treats no expiry as an empty field', () => {
    expect(toDateTimeLocalValue(null)).toBe('');
  });
});
