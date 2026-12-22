import type { UrlResource } from '@url-shortener/shared';
import type { UrlRecord } from '../../db/schema';
import { getUrlStatus } from './url-status';

export type UrlRow = UrlRecord & { clickCount: number };

export function toUrlResource(row: UrlRow, shortUrlBase: string, now = new Date()): UrlResource {
  return {
    id: row.id,
    shortCode: row.shortCode,
    shortUrl: `${shortUrlBase.replace(/\/+$/, '')}/${row.shortCode}`,
    originalUrl: row.originalUrl,
    isActive: row.isActive,
    status: getUrlStatus(row, now),
    clickCount: row.clickCount,
    expiresAt: row.expiresAt?.toISOString() ?? null,
    createdAt: row.createdAt.toISOString(),
  };
}
