import { describe, expect, it } from 'vitest';
import { formatCountry, formatUtcDay } from './format-label';

describe('formatCountry', () => {
  it('turns a country code into its name', () => {
    expect(formatCountry('DE')).toBe('Germany');
    expect(formatCountry('US')).toBe('United States');
  });

  it('falls back to the raw value when it is not a valid region code', () => {
    expect(formatCountry('not a region')).toBe('not a region');
  });
});

describe('formatUtcDay', () => {
  it('labels a UTC day without shifting it by the local time zone', () => {
    expect(formatUtcDay('2026-12-04')).toMatch(/Dec/);
    expect(formatUtcDay('2026-12-04')).toMatch(/4/);
    expect(formatUtcDay('2027-01-01')).toMatch(/Jan/);
  });
});
