export const MAX_URL_LENGTH = 2048;
export const SHORT_CODE_MIN_LENGTH = 3;
export const SHORT_CODE_MAX_LENGTH = 32;
export const SHORT_CODE_PATTERN = new RegExp(
  `^[A-Za-z0-9_-]{${String(SHORT_CODE_MIN_LENGTH)},${String(SHORT_CODE_MAX_LENGTH)}}$`,
);

/** Derived from is_active and expires_at, never stored. A disabled link is "disabled" even if also expired. */
export const URL_STATUSES = ['active', 'disabled', 'expired'] as const;
export type UrlStatus = (typeof URL_STATUSES)[number];

export const URL_SORT_FIELDS = ['createdAt', 'originalUrl'] as const;
export type UrlSortField = (typeof URL_SORT_FIELDS)[number];

export const SORT_ORDERS = ['asc', 'desc'] as const;
export type SortOrder = (typeof SORT_ORDERS)[number];

export const MAX_SEARCH_LENGTH = 100;
