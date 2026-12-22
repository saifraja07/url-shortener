import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import {
  apiErrorSchema,
  createUrlResponseSchema,
  listUrlsResponseSchema,
} from '@url-shortener/shared';
import { anonymousSessions, urls } from '../src/db/schema';
import {
  TEST_SHORT_URL_BASE,
  createTestClient,
  extractCookie,
  jsonRequest,
} from './helpers/test-app';
import { createTestDatabase } from './helpers/test-database';

const testDatabase = await createTestDatabase();
const { db } = testDatabase;
const client = createTestClient(db);

beforeEach(async () => {
  await testDatabase.resetData();
});
afterAll(async () => {
  await testDatabase.close();
});

async function createUrl(body: unknown, cookie?: string) {
  return client.request(
    '/api/v1/urls',
    jsonRequest('POST', body, cookie ? { Cookie: cookie } : {}),
  );
}

async function createUrlAsNewGuest(originalUrl: string) {
  const response = await createUrl({ originalUrl });
  const cookie = extractCookie(response, 'guest_session');
  if (!cookie) throw new Error('Expected a guest_session cookie');
  return { response, cookie };
}

describe('POST /api/v1/urls', () => {
  it('shortens a URL for a visitor without a session and starts a guest session', async () => {
    const { response } = await createUrlAsNewGuest('https://example.com/some/long/path?x=1');

    expect(response.status).toBe(201);
    const { data } = createUrlResponseSchema.parse(await response.json());
    expect(data.originalUrl).toBe('https://example.com/some/long/path?x=1');
    expect(data.shortCode).toMatch(/^[0-9A-Za-z]{7}$/);
    expect(data.shortUrl).toBe(`${TEST_SHORT_URL_BASE}/${data.shortCode}`);
    expect(data.isActive).toBe(true);
    expect(data.expiresAt).toBeNull();
  });

  it('attaches the URL to the existing guest session', async () => {
    const first = await createUrlAsNewGuest('https://example.com/one');
    const second = await createUrl({ originalUrl: 'https://example.com/two' }, first.cookie);

    expect(extractCookie(second, 'guest_session')).toBeUndefined();
    const rows = await db.select().from(urls);
    expect(rows).toHaveLength(2);
    expect(new Set(rows.map((row) => row.ownerAnonymousSessionId)).size).toBe(1);
    expect(rows.every((row) => row.ownerUserId === null)).toBe(true);
  });

  it('stores a future expiry', async () => {
    const expiresAt = new Date(Date.now() + 86_400_000).toISOString();
    const response = await createUrl({ originalUrl: 'https://example.com', expiresAt });

    const { data } = createUrlResponseSchema.parse(await response.json());
    expect(data.expiresAt).toBe(expiresAt);
  });

  it.each([
    ['javascript: scheme', { originalUrl: 'javascript:alert(1)' }],
    ['ftp scheme', { originalUrl: 'ftp://example.com/file' }],
    ['no scheme', { originalUrl: 'example.com' }],
    ['embedded credentials', { originalUrl: 'https://user:pass@example.com' }],
    ['empty string', { originalUrl: '' }],
    ['missing field', {}],
    ['past expiry', { originalUrl: 'https://example.com', expiresAt: '2000-01-01T00:00:00Z' }],
  ])('rejects %s with a validation error and creates nothing', async (_label, body) => {
    const response = await createUrl(body);

    expect(response.status).toBe(400);
    const { error } = apiErrorSchema.parse(await response.json());
    expect(error.code).toBe('VALIDATION_FAILED');
    expect(error.details?.length).toBeGreaterThan(0);
    expect(await db.select().from(urls)).toHaveLength(0);
    // Invalid requests must not start guest sessions or set cookies.
    expect(await db.select().from(anonymousSessions)).toHaveLength(0);
    expect(response.headers.getSetCookie()).toHaveLength(0);
  });

  it('rejects a body that is not JSON', async () => {
    const response = await client.request('/api/v1/urls', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: 'not json',
    });

    expect(response.status).toBe(400);
  });

  it('rejects links that point back at this service', async () => {
    const response = await createUrl({ originalUrl: `${TEST_SHORT_URL_BASE}/abc1234` });

    expect(response.status).toBe(400);
    const { error } = apiErrorSchema.parse(await response.json());
    expect(error.details?.[0]?.path).toBe('originalUrl');
  });

  it('rejects cross-origin requests before doing any work', async () => {
    const response = await client.request(
      '/api/v1/urls',
      jsonRequest(
        'POST',
        { originalUrl: 'https://example.com' },
        { Origin: 'https://evil.example' },
      ),
    );

    expect(response.status).toBe(403);
    expect(await db.select().from(urls)).toHaveLength(0);
  });
});

describe('GET /api/v1/urls', () => {
  it('requires a guest session', async () => {
    const response = await client.request('/api/v1/urls');

    expect(response.status).toBe(401);
  });

  it("lists only the caller's own URLs, newest first", async () => {
    const mine = await createUrlAsNewGuest('https://example.com/mine-1');
    await createUrl({ originalUrl: 'https://example.com/mine-2' }, mine.cookie);
    await createUrlAsNewGuest('https://example.com/someone-else');

    const response = await client.request('/api/v1/urls', { headers: { Cookie: mine.cookie } });

    expect(response.status).toBe(200);
    const body = listUrlsResponseSchema.parse(await response.json());
    expect(body.data.map((url) => url.originalUrl)).toEqual([
      'https://example.com/mine-2',
      'https://example.com/mine-1',
    ]);
    expect(body.pagination).toEqual({ page: 1, pageSize: 20, totalItems: 2, totalPages: 1 });
  });

  it('paginates', async () => {
    const guest = await createUrlAsNewGuest('https://example.com/1');
    await createUrl({ originalUrl: 'https://example.com/2' }, guest.cookie);
    await createUrl({ originalUrl: 'https://example.com/3' }, guest.cookie);

    const response = await client.request('/api/v1/urls?page=2&pageSize=2', {
      headers: { Cookie: guest.cookie },
    });

    const body = listUrlsResponseSchema.parse(await response.json());
    expect(body.data).toHaveLength(1);
    expect(body.pagination).toEqual({ page: 2, pageSize: 2, totalItems: 3, totalPages: 2 });
  });

  it.each(['page=0', 'pageSize=1000', 'page=abc'])('rejects invalid query %s', async (query) => {
    const guest = await createUrlAsNewGuest('https://example.com/1');
    const response = await client.request(`/api/v1/urls?${query}`, {
      headers: { Cookie: guest.cookie },
    });

    expect(response.status).toBe(400);
  });
});
