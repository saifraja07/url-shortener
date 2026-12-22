import { describe, expect, it } from 'vitest';
import { analyticsQuerySchema } from '../src/schemas/analytics.schema';

describe('analyticsQuerySchema', () => {
  it('defaults to 30 days', () => {
    expect(analyticsQuerySchema.parse({})).toEqual({ days: 30 });
  });

  it.each(['7', '30', '90'])('accepts %s days from a query string', (days) => {
    expect(analyticsQuerySchema.parse({ days }).days).toBe(Number(days));
  });

  it.each(['0', '1', '31', '365', '-7', 'abc', '7.5'])('rejects %s days', (days) => {
    expect(analyticsQuerySchema.safeParse({ days }).success).toBe(false);
  });
});
