import {
  ERROR_CODES,
  type CreateUrlInput,
  type ListUrlsResponse,
  type UpdateUrlInput,
  type UrlListQuery,
  type UrlResource,
  type UrlAnalytics,
  type UrlSummary,
} from '@url-shortener/shared';
import type { Database } from '../../db/client';
import { AppError } from '../../lib/app-error';
import { generateShortCode } from '../../lib/short-code-generator';
import { getUrlAnalytics } from '../analytics/analytics.service';
import { toUrlResource } from './url.mapper';
import type { UrlOwner } from './url-owner';
import {
  countUrlsByOwner,
  deleteUrlForOwner,
  findUrlForOwner,
  insertUrlIfShortCodeFree,
  listUrlsByOwner,
  summarizeUrlsByOwner,
  updateUrlForOwner,
  type UrlPatch,
} from './urls.repository';

export const MAX_SHORT_CODE_ATTEMPTS = 5;

export interface UrlServiceOptions {
  shortUrlBase: string;
  generateShortCode?: () => string;
}

function pointsToThisService(destination: string, shortUrlBase: string): boolean {
  return new URL(destination).host === new URL(shortUrlBase).host;
}

/** Prevents redirect loops and short-link chains through this service. */
function assertNotSelfReferential(destination: string, shortUrlBase: string): void {
  if (pointsToThisService(destination, shortUrlBase)) {
    throw new AppError(ERROR_CODES.VALIDATION_FAILED, 'Request validation failed.', 400, [
      { path: 'originalUrl', message: 'Links to this service cannot be shortened' },
    ]);
  }
}

/** Missing and not-yours are deliberately indistinguishable, so ids cannot be probed. */
function urlNotFound(): AppError {
  return new AppError(ERROR_CODES.URL_NOT_FOUND, 'This link does not exist.', 404);
}

export async function createUrlForOwner(
  db: Database,
  owner: UrlOwner,
  input: CreateUrlInput,
  options: UrlServiceOptions,
): Promise<UrlResource> {
  assertNotSelfReferential(input.originalUrl, options.shortUrlBase);

  const nextShortCode = options.generateShortCode ?? generateShortCode;

  for (let attempt = 1; attempt <= MAX_SHORT_CODE_ATTEMPTS; attempt += 1) {
    const created = await insertUrlIfShortCodeFree(db, {
      shortCode: nextShortCode(),
      originalUrl: input.originalUrl,
      owner,
      expiresAt: input.expiresAt === undefined ? null : new Date(input.expiresAt),
    });

    if (created) return toUrlResource({ ...created, clickCount: 0 }, options.shortUrlBase);
  }

  throw new AppError(
    ERROR_CODES.SHORT_CODE_GENERATION_FAILED,
    'Could not generate a unique short link. Please try again.',
    503,
  );
}

export async function getUrlForOwner(
  db: Database,
  owner: UrlOwner,
  id: string,
  shortUrlBase: string,
): Promise<UrlResource> {
  const url = await findUrlForOwner(db, id, owner);
  if (!url) throw urlNotFound();
  return toUrlResource(url, shortUrlBase);
}

export async function updateUrlOfOwner(
  db: Database,
  owner: UrlOwner,
  id: string,
  input: UpdateUrlInput,
  shortUrlBase: string,
): Promise<UrlResource> {
  if (input.originalUrl !== undefined) assertNotSelfReferential(input.originalUrl, shortUrlBase);

  const patch: UrlPatch = {
    ...(input.originalUrl !== undefined && { originalUrl: input.originalUrl }),
    ...(input.isActive !== undefined && { isActive: input.isActive }),
    ...(input.expiresAt !== undefined && {
      expiresAt: input.expiresAt === null ? null : new Date(input.expiresAt),
    }),
  };

  const updated = await updateUrlForOwner(db, id, owner, patch);
  if (!updated) throw urlNotFound();

  // Re-read so the response carries the same derived fields (click count) as every other read.
  const row = await findUrlForOwner(db, id, owner);
  if (!row) throw urlNotFound();
  return toUrlResource(row, shortUrlBase);
}

export async function deleteUrlOfOwner(db: Database, owner: UrlOwner, id: string): Promise<void> {
  if (!(await deleteUrlForOwner(db, id, owner))) throw urlNotFound();
}

export async function listUrlsForOwner(
  db: Database,
  owner: UrlOwner,
  query: UrlListQuery,
  shortUrlBase: string,
  now = new Date(),
): Promise<ListUrlsResponse> {
  const filters = {
    ...(query.q !== undefined && { search: query.q }),
    ...(query.status !== undefined && { status: query.status }),
  };

  const [records, totalItems] = await Promise.all([
    listUrlsByOwner(db, owner, {
      filters,
      sortBy: query.sortBy,
      sortOrder: query.sortOrder,
      limit: query.pageSize,
      offset: (query.page - 1) * query.pageSize,
      now,
    }),
    countUrlsByOwner(db, owner, filters, now),
  ]);

  return {
    data: records.map((record) => toUrlResource(record, shortUrlBase, now)),
    pagination: {
      page: query.page,
      pageSize: query.pageSize,
      totalItems,
      totalPages: Math.ceil(totalItems / query.pageSize),
    },
  };
}

export function summarizeUrlsOfOwner(
  db: Database,
  owner: UrlOwner,
  now = new Date(),
): Promise<UrlSummary> {
  return summarizeUrlsByOwner(db, owner, now);
}

/** Ownership is verified first, then the (ownership-agnostic) analytics module is queried. */
export async function getAnalyticsForOwner(
  db: Database,
  owner: UrlOwner,
  id: string,
  days: number,
): Promise<UrlAnalytics> {
  const url = await findUrlForOwner(db, id, owner);
  if (!url) throw urlNotFound();
  return getUrlAnalytics(db, url.id, days);
}
