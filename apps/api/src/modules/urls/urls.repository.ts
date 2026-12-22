import { and, asc, count, desc, eq, getTableColumns, ilike, or, sql, type SQL } from 'drizzle-orm';
import type { SortOrder, UrlSortField, UrlStatus } from '@url-shortener/shared';
import type { Database } from '../../db/client';
import { dailyUrlStats, urls } from '../../db/schema';
import type { UrlOwner } from './url-owner';
import { statusCondition } from './url-status';
import type { UrlRow } from './url.mapper';

export interface NewUrl {
  shortCode: string;
  originalUrl: string;
  owner: UrlOwner;
  expiresAt: Date | null;
}

export interface UrlPatch {
  originalUrl?: string;
  isActive?: boolean;
  expiresAt?: Date | null;
}

export interface UrlListFilters {
  search?: string;
  status?: UrlStatus;
}

export interface UrlListOptions {
  filters: UrlListFilters;
  sortBy: UrlSortField;
  sortOrder: SortOrder;
  limit: number;
  offset: number;
  now: Date;
}

function ownerColumns(owner: UrlOwner) {
  return owner.type === 'user'
    ? { ownerUserId: owner.userId, ownerAnonymousSessionId: null }
    : { ownerUserId: null, ownerAnonymousSessionId: owner.anonymousSessionId };
}

/**
 * URL rows with their all-time click count, read from the pre-aggregated daily counters.
 *
 * This deliberately uses a LEFT JOIN + GROUP BY rather than a correlated subquery: when a query
 * has a single table, Drizzle renders column references unqualified, so a subquery referring
 * to `urls.id` silently binds to the subquery's own `id` column and always counts zero.
 */
function selectUrlRows(db: Database) {
  return db
    .select({
      ...getTableColumns(urls),
      clickCount: sql<number>`coalesce(sum(${dailyUrlStats.clickCount}), 0)`.mapWith(Number),
    })
    .from(urls)
    .leftJoin(dailyUrlStats, eq(dailyUrlStats.urlId, urls.id));
}

/** Every query that touches a specific owner's links goes through this condition. */
function ownerFilter(owner: UrlOwner): SQL {
  return owner.type === 'user'
    ? eq(urls.ownerUserId, owner.userId)
    : eq(urls.ownerAnonymousSessionId, owner.anonymousSessionId);
}

/** Escapes LIKE wildcards so user input is matched literally ("100%" must not match everything). */
function escapeLikePattern(value: string): string {
  return value.replace(/[\\%_]/g, '\\$&');
}

function listConditions(owner: UrlOwner, filters: UrlListFilters, now: Date): SQL {
  const conditions: (SQL | undefined)[] = [ownerFilter(owner)];

  if (filters.search !== undefined) {
    const pattern = `%${escapeLikePattern(filters.search)}%`;
    conditions.push(or(ilike(urls.originalUrl, pattern), ilike(urls.shortCode, pattern)));
  }
  if (filters.status !== undefined) conditions.push(statusCondition(filters.status, now));

  return and(...conditions) ?? ownerFilter(owner);
}

function listOrdering(sortBy: UrlSortField, sortOrder: SortOrder) {
  const direction = sortOrder === 'asc' ? asc : desc;
  const column = sortBy === 'originalUrl' ? urls.originalUrl : urls.createdAt;
  // The id tie-breaker keeps pagination stable when sort values are equal.
  return [direction(column), direction(urls.id)];
}

/**
 * Inserts a URL, returning undefined when the short code is already taken. Conflict handling is
 * done by the database (not check-then-insert), so concurrent requests cannot race.
 */
export async function insertUrlIfShortCodeFree(db: Database, newUrl: NewUrl) {
  const [url] = await db
    .insert(urls)
    .values({
      shortCode: newUrl.shortCode,
      originalUrl: newUrl.originalUrl,
      expiresAt: newUrl.expiresAt,
      ...ownerColumns(newUrl.owner),
    })
    .onConflictDoNothing({ target: urls.shortCode })
    .returning();
  return url;
}

/** Public lookup used by the redirect. Management code must use the *ForOwner functions. */
export async function findUrlByShortCode(db: Database, shortCode: string) {
  const [url] = await db.select().from(urls).where(eq(urls.shortCode, shortCode)).limit(1);
  return url;
}

export async function findUrlForOwner(
  db: Database,
  id: string,
  owner: UrlOwner,
): Promise<UrlRow | undefined> {
  const [url] = await selectUrlRows(db)
    .where(and(eq(urls.id, id), ownerFilter(owner)))
    .groupBy(urls.id)
    .limit(1);
  return url;
}

/** Ownership is part of the UPDATE itself, so there is no gap between checking and writing. */
export async function updateUrlForOwner(
  db: Database,
  id: string,
  owner: UrlOwner,
  patch: UrlPatch,
) {
  const [url] = await db
    .update(urls)
    .set(patch)
    .where(and(eq(urls.id, id), ownerFilter(owner)))
    .returning();
  return url;
}

export async function deleteUrlForOwner(
  db: Database,
  id: string,
  owner: UrlOwner,
): Promise<boolean> {
  const deleted = await db
    .delete(urls)
    .where(and(eq(urls.id, id), ownerFilter(owner)))
    .returning({ id: urls.id });
  return deleted.length > 0;
}

export async function listUrlsByOwner(
  db: Database,
  owner: UrlOwner,
  options: UrlListOptions,
): Promise<UrlRow[]> {
  return selectUrlRows(db)
    .where(listConditions(owner, options.filters, options.now))
    .groupBy(urls.id)
    .orderBy(...listOrdering(options.sortBy, options.sortOrder))
    .limit(options.limit)
    .offset(options.offset);
}

export async function countUrlsByOwner(
  db: Database,
  owner: UrlOwner,
  filters: UrlListFilters,
  now: Date,
) {
  const [row] = await db
    .select({ total: count() })
    .from(urls)
    .where(listConditions(owner, filters, now));
  return row?.total ?? 0;
}

export async function summarizeUrlsByOwner(db: Database, owner: UrlOwner, now: Date) {
  const countWhere = (condition: SQL | undefined) =>
    sql<number>`count(*) filter (where ${condition})`.mapWith(Number);

  const [counts] = await db
    .select({
      totalLinks: count(),
      activeLinks: countWhere(statusCondition('active', now)),
      disabledLinks: countWhere(statusCondition('disabled', now)),
      expiredLinks: countWhere(statusCondition('expired', now)),
    })
    .from(urls)
    .where(ownerFilter(owner));

  const [clicks] = await db
    .select({
      totalClicks: sql<number>`coalesce(sum(${dailyUrlStats.clickCount}), 0)`.mapWith(Number),
    })
    .from(dailyUrlStats)
    .innerJoin(urls, eq(dailyUrlStats.urlId, urls.id))
    .where(ownerFilter(owner));

  return {
    totalLinks: counts?.totalLinks ?? 0,
    totalClicks: clicks?.totalClicks ?? 0,
    activeLinks: counts?.activeLinks ?? 0,
    disabledLinks: counts?.disabledLinks ?? 0,
    expiredLinks: counts?.expiredLinks ?? 0,
  };
}
