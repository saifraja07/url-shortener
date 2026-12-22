export const DEVICE_CATEGORIES = ['desktop', 'mobile', 'tablet', 'bot', 'unknown'] as const;

export type DeviceCategory = (typeof DEVICE_CATEGORIES)[number];

/** Selectable reporting windows, in days (UTC, inclusive of today). */
export const ANALYTICS_RANGE_DAYS = [7, 30, 90] as const;
export const DEFAULT_ANALYTICS_RANGE_DAYS = 30;

/** Each breakdown (browsers, referrers, ...) returns at most this many rows. */
export const ANALYTICS_BREAKDOWN_LIMIT = 10;
