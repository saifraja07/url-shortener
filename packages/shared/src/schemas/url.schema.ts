import { z } from 'zod';
import {
  MAX_SEARCH_LENGTH,
  MAX_URL_LENGTH,
  SHORT_CODE_PATTERN,
  SORT_ORDERS,
  URL_SORT_FIELDS,
  URL_STATUSES,
} from '../constants/url.constants';
import { paginationMetaSchema, paginationQuerySchema } from './pagination.schema';

const ALLOWED_PROTOCOLS: readonly string[] = ['http:', 'https:'];

/** True for absolute http(s) URLs with a host and no embedded credentials. */
export function isHttpUrl(value: string): boolean {
  try {
    const url = new URL(value);
    return (
      ALLOWED_PROTOCOLS.includes(url.protocol) &&
      url.hostname.length > 0 &&
      url.username === '' &&
      url.password === ''
    );
  } catch {
    return false;
  }
}

export const destinationUrlSchema = z
  .string()
  .trim()
  .min(1, 'Enter a URL')
  .max(MAX_URL_LENGTH, `URL must be at most ${String(MAX_URL_LENGTH)} characters`)
  .refine(isHttpUrl, 'Enter a valid http:// or https:// URL');

export const shortCodeSchema = z.string().regex(SHORT_CODE_PATTERN);

export const urlStatusSchema = z.enum(URL_STATUSES);

const futureDateTimeSchema = z.iso
  .datetime({ offset: true })
  .refine((value) => new Date(value).getTime() > Date.now(), 'Expiry must be in the future');

export const createUrlSchema = z.object({
  originalUrl: destinationUrlSchema,
  expiresAt: futureDateTimeSchema.optional(),
});

/**
 * Partial update. `expiresAt: null` removes the expiry. The short code is intentionally not
 * editable, so links that have been shared never break.
 */
export const updateUrlSchema = z
  .object({
    originalUrl: destinationUrlSchema.optional(),
    isActive: z.boolean().optional(),
    expiresAt: futureDateTimeSchema.nullable().optional(),
  })
  .refine(
    (update) => Object.values(update).some((value) => value !== undefined),
    'Provide at least one field to update',
  );

export const urlListQuerySchema = paginationQuerySchema.extend({
  q: z
    .string()
    .trim()
    .max(MAX_SEARCH_LENGTH)
    .optional()
    .transform((value) => (value === '' ? undefined : value)),
  status: urlStatusSchema.optional(),
  sortBy: z.enum(URL_SORT_FIELDS).default('createdAt'),
  sortOrder: z.enum(SORT_ORDERS).default('desc'),
});

export const urlResourceSchema = z.object({
  id: z.uuid(),
  shortCode: z.string(),
  shortUrl: z.string(),
  originalUrl: z.string(),
  isActive: z.boolean(),
  status: urlStatusSchema,
  /** All-time human clicks. Approximate: recording is best-effort (see the analytics module). */
  clickCount: z.number().int().min(0),
  expiresAt: z.string().nullable(),
  createdAt: z.string(),
});

export const urlSummarySchema = z.object({
  totalLinks: z.number().int().min(0),
  totalClicks: z.number().int().min(0),
  activeLinks: z.number().int().min(0),
  disabledLinks: z.number().int().min(0),
  expiredLinks: z.number().int().min(0),
});

export const urlResponseSchema = z.object({ data: urlResourceSchema });
export const createUrlResponseSchema = urlResponseSchema;

export const listUrlsResponseSchema = z.object({
  data: z.array(urlResourceSchema),
  pagination: paginationMetaSchema,
});

export const urlSummaryResponseSchema = z.object({ data: urlSummarySchema });

export type CreateUrlInput = z.infer<typeof createUrlSchema>;
export type UpdateUrlInput = z.infer<typeof updateUrlSchema>;
export type UrlListQuery = z.output<typeof urlListQuerySchema>;
export type UrlResource = z.infer<typeof urlResourceSchema>;
export type UrlSummary = z.infer<typeof urlSummarySchema>;
export type CreateUrlResponse = z.infer<typeof createUrlResponseSchema>;
export type ListUrlsResponse = z.infer<typeof listUrlsResponseSchema>;
export type UrlSummaryResponse = z.infer<typeof urlSummaryResponseSchema>;
