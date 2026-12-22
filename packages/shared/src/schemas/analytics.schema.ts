import { z } from 'zod';
import {
  ANALYTICS_RANGE_DAYS,
  DEFAULT_ANALYTICS_RANGE_DAYS,
} from '../constants/analytics.constants';

export const analyticsQuerySchema = z.object({
  days: z.coerce
    .number()
    .refine(
      (value) => (ANALYTICS_RANGE_DAYS as readonly number[]).includes(value),
      `days must be one of ${ANALYTICS_RANGE_DAYS.join(', ')}`,
    )
    .default(DEFAULT_ANALYTICS_RANGE_DAYS),
});

/** A null label means "not known" (e.g. a direct visit has no referrer). */
export const breakdownItemSchema = z.object({
  label: z.string().nullable(),
  clicks: z.number().int().min(0),
});

export const dailyClicksSchema = z.object({
  date: z.string(),
  clicks: z.number().int().min(0),
});

export const urlAnalyticsSchema = z.object({
  /** All-time human clicks. */
  totalClicks: z.number().int().min(0),
  range: z.object({ days: z.number().int(), from: z.string(), to: z.string() }),
  clicksInRange: z.number().int().min(0),
  /** One entry per day in the range, zero-filled. */
  daily: z.array(dailyClicksSchema),
  devices: z.array(breakdownItemSchema),
  browsers: z.array(breakdownItemSchema),
  operatingSystems: z.array(breakdownItemSchema),
  referrers: z.array(breakdownItemSchema),
  countries: z.array(breakdownItemSchema),
});

export const urlAnalyticsResponseSchema = z.object({ data: urlAnalyticsSchema });

export type AnalyticsQuery = z.output<typeof analyticsQuerySchema>;
export type BreakdownItem = z.infer<typeof breakdownItemSchema>;
export type DailyClicks = z.infer<typeof dailyClicksSchema>;
export type UrlAnalytics = z.infer<typeof urlAnalyticsSchema>;
export type UrlAnalyticsResponse = z.infer<typeof urlAnalyticsResponseSchema>;
