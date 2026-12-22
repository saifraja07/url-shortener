import type { Context } from 'hono';
import {
  analyticsQuerySchema,
  createUrlSchema,
  updateUrlSchema,
  urlListQuerySchema,
  type CreateUrlResponse,
  type UrlAnalyticsResponse,
  type UrlSummaryResponse,
} from '@url-shortener/shared';
import type { AppEnv } from '../../app-env';
import { parseJsonBody, parseQuery } from '../../lib/request-validation';
import { parseUrlId } from './url-id';
import { resolveUrlOwner } from './url-owner.resolver';
import {
  createUrlForOwner,
  deleteUrlOfOwner,
  getAnalyticsForOwner,
  getUrlForOwner,
  listUrlsForOwner,
  summarizeUrlsOfOwner,
  updateUrlOfOwner,
} from './urls.service';

export async function createUrl(c: Context<AppEnv>) {
  // Validate first: invalid requests must not start sessions or touch the database.
  const input = await parseJsonBody(c, createUrlSchema);
  const owner = await resolveUrlOwner(c, { createIfMissing: true });
  const url = await createUrlForOwner(c.var.db, owner, input, {
    shortUrlBase: c.env.SHORT_URL_BASE,
  });

  const body: CreateUrlResponse = { data: url };
  return c.json(body, 201);
}

export async function listUrls(c: Context<AppEnv>) {
  const query = parseQuery(c, urlListQuerySchema);
  const owner = await resolveUrlOwner(c, { createIfMissing: false });
  return c.json(await listUrlsForOwner(c.var.db, owner, query, c.env.SHORT_URL_BASE));
}

export async function getUrlSummary(c: Context<AppEnv>) {
  const owner = await resolveUrlOwner(c, { createIfMissing: false });
  const body: UrlSummaryResponse = { data: await summarizeUrlsOfOwner(c.var.db, owner) };
  return c.json(body);
}

export async function getUrl(c: Context<AppEnv>) {
  const id = parseUrlId(c);
  const owner = await resolveUrlOwner(c, { createIfMissing: false });
  return c.json({ data: await getUrlForOwner(c.var.db, owner, id, c.env.SHORT_URL_BASE) });
}

export async function updateUrl(c: Context<AppEnv>) {
  const id = parseUrlId(c);
  const input = await parseJsonBody(c, updateUrlSchema);
  const owner = await resolveUrlOwner(c, { createIfMissing: false });
  const url = await updateUrlOfOwner(c.var.db, owner, id, input, c.env.SHORT_URL_BASE);
  return c.json({ data: url });
}

export async function deleteUrl(c: Context<AppEnv>) {
  const id = parseUrlId(c);
  const owner = await resolveUrlOwner(c, { createIfMissing: false });
  await deleteUrlOfOwner(c.var.db, owner, id);
  return c.body(null, 204);
}

export async function getUrlAnalyticsHandler(c: Context<AppEnv>) {
  const id = parseUrlId(c);
  const { days } = parseQuery(c, analyticsQuerySchema);
  const owner = await resolveUrlOwner(c, { createIfMissing: false });
  const body: UrlAnalyticsResponse = {
    data: await getAnalyticsForOwner(c.var.db, owner, id, days),
  };
  return c.json(body);
}
