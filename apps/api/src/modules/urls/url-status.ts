import { and, eq, gt, isNull, lte, or, type SQL } from 'drizzle-orm';
import type { UrlStatus } from '@url-shortener/shared';
import { urls, type UrlRecord } from '../../db/schema';

/** The one definition of a link's status, shared by the API responses and the redirect. */
export function getUrlStatus(
  record: Pick<UrlRecord, 'isActive' | 'expiresAt'>,
  now: Date,
): UrlStatus {
  if (!record.isActive) return 'disabled';
  if (record.expiresAt && record.expiresAt.getTime() <= now.getTime()) return 'expired';
  return 'active';
}

/** SQL equivalent of getUrlStatus, so filtering happens in the database. */
export function statusCondition(status: UrlStatus, now: Date): SQL | undefined {
  switch (status) {
    case 'disabled':
      return eq(urls.isActive, false);
    case 'expired':
      return and(eq(urls.isActive, true), lte(urls.expiresAt, now));
    case 'active':
      return and(eq(urls.isActive, true), or(isNull(urls.expiresAt), gt(urls.expiresAt, now)));
  }
}
