import { eq } from 'drizzle-orm';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import {
  apiErrorSchema,
  listUrlsResponseSchema,
  urlResponseSchema,
  urlSummaryResponseSchema,
  type UrlResource,
} from '@url-shortener/shared';
import { clickEvents, urls, users } from '../src/db/schema';
import { cookieHeader, createGuestLinks, registerAndGetSession } from './helpers/auth-requests';
import { insertUrl } from './helpers/factories';
import { createTestClient, jsonRequest } from './helpers/test-app';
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

const HOUR_MS = 3_600_000;
const inHours = (hours: number) => new Date(Date.now() + hours * HOUR_MS);
const NO_SUCH_ID = '00000000-0000-4000-8000-000000000000';

async function signUp(email: string) {
  const { cookie } = await registerAndGetSession(client, email);
  const [user] = await db.select().from(users).where(eq(users.email, email));
  if (!user) throw new Error('Expected the user to exist');
  return { cookie, userId: user.id };
}

function request(path: string, cookie: string | undefined, init: RequestInit = {}) {
  return client.request(path, {
    ...init,
    headers: { ...(init.headers as Record<string, string> | undefined), ...cookieHeader(cookie) },
  });
}

function patch(id: string, cookie: string | undefined, body: unknown) {
  return client.request(`/api/v1/urls/${id}`, jsonRequest('PATCH', body, cookieHeader(cookie)));
}

function del(id: string, cookie: string | undefined) {
  return client.request(`/api/v1/urls/${id}`, jsonRequest('DELETE', {}, cookieHeader(cookie)));
}

async function listAs(cookie: string, query = ''): Promise<UrlResource[]> {
  const response = await request(`/api/v1/urls${query}`, cookie);
  expect(response.status).toBe(200);
  return listUrlsResponseSchema.parse(await response.json()).data;
}

describe('listing: search', () => {
  it('matches the destination or the short code, ignoring case', async () => {
    const { cookie, userId } = await signUp('ada@example.com');
    await insertUrl(db, {
      ownerUserId: userId,
      shortCode: 'docs001',
      originalUrl: 'https://Example.com/Guide',
    });
    await insertUrl(db, {
      ownerUserId: userId,
      shortCode: 'blog002',
      originalUrl: 'https://example.org/post',
    });

    expect((await listAs(cookie, '?q=GUIDE')).map((url) => url.shortCode)).toEqual(['docs001']);
    expect((await listAs(cookie, '?q=blog')).map((url) => url.shortCode)).toEqual(['blog002']);
    expect(await listAs(cookie, '?q=nothing-matches')).toHaveLength(0);
  });

  it('treats % and _ literally instead of as wildcards', async () => {
    const { cookie, userId } = await signUp('ada@example.com');
    await insertUrl(db, {
      ownerUserId: userId,
      shortCode: 'sale001',
      originalUrl: 'https://example.com/100%-off',
    });
    await insertUrl(db, {
      ownerUserId: userId,
      shortCode: 'plain02',
      originalUrl: 'https://example.com/plain',
    });

    expect((await listAs(cookie, '?q=%25')).map((url) => url.shortCode)).toEqual(['sale001']);
    expect(await listAs(cookie, '?q=_')).toHaveLength(0);
  });

  it("never searches other people's links", async () => {
    const ada = await signUp('ada@example.com');
    const grace = await signUp('grace@example.com');
    await insertUrl(db, {
      ownerUserId: grace.userId,
      originalUrl: 'https://example.com/secret-plan',
    });

    expect(await listAs(ada.cookie, '?q=secret')).toHaveLength(0);
  });
});

describe('listing: status filter', () => {
  async function seedMixedLinks() {
    const { cookie, userId } = await signUp('ada@example.com');
    const base = { ownerUserId: userId };
    await insertUrl(db, { ...base, shortCode: 'live001' });
    await insertUrl(db, { ...base, shortCode: 'live002', expiresAt: inHours(24) });
    await insertUrl(db, { ...base, shortCode: 'off0001', isActive: false });
    await insertUrl(db, { ...base, shortCode: 'old0001', expiresAt: inHours(-1) });
    await insertUrl(db, { ...base, shortCode: 'offold1', isActive: false, expiresAt: inHours(-1) });
    return cookie;
  }

  it.each([
    ['active', ['live001', 'live002']],
    ['disabled', ['off0001', 'offold1']],
    ['expired', ['old0001']],
  ])('returns only %s links, each labelled with that status', async (status, expectedCodes) => {
    const cookie = await seedMixedLinks();

    const result = await listAs(cookie, `?status=${status}`);

    expect(result.map((url) => url.shortCode).sort()).toEqual(expectedCodes);
    expect(result.every((url) => url.status === status)).toBe(true);
  });

  it('reports the filtered total in the pagination metadata', async () => {
    const cookie = await seedMixedLinks();

    const response = await request('/api/v1/urls?status=active&pageSize=1&page=2', cookie);

    const body = listUrlsResponseSchema.parse(await response.json());
    expect(body.data).toHaveLength(1);
    expect(body.pagination).toMatchObject({ totalItems: 2, totalPages: 2, page: 2 });
  });

  it('combines search with status', async () => {
    const cookie = await seedMixedLinks();

    expect(
      (await listAs(cookie, '?q=off&status=disabled')).map((url) => url.shortCode).sort(),
    ).toEqual(['off0001', 'offold1']);
    expect(await listAs(cookie, '?q=live&status=disabled')).toHaveLength(0);
  });
});

describe('listing: sorting and validation', () => {
  async function seedOrdered() {
    const { cookie, userId } = await signUp('ada@example.com');
    const entries = [
      { shortCode: 'bbb0001', originalUrl: 'https://b.example.com', createdAt: inHours(-3) },
      { shortCode: 'ccc0002', originalUrl: 'https://c.example.com', createdAt: inHours(-2) },
      { shortCode: 'aaa0003', originalUrl: 'https://a.example.com', createdAt: inHours(-1) },
    ];
    for (const entry of entries) await insertUrl(db, { ownerUserId: userId, ...entry });
    return cookie;
  }

  it.each([
    ['', ['aaa0003', 'ccc0002', 'bbb0001']],
    ['?sortBy=createdAt&sortOrder=asc', ['bbb0001', 'ccc0002', 'aaa0003']],
    ['?sortBy=originalUrl&sortOrder=asc', ['aaa0003', 'bbb0001', 'ccc0002']],
    ['?sortBy=originalUrl&sortOrder=desc', ['ccc0002', 'bbb0001', 'aaa0003']],
  ])('orders results for %j', async (query, expected) => {
    const cookie = await seedOrdered();

    expect((await listAs(cookie, query)).map((url) => url.shortCode)).toEqual(expected);
  });

  it.each(['status=archived', 'sortBy=password', 'sortOrder=sideways', `q=${'a'.repeat(101)}`])(
    'rejects invalid query %s',
    async (query) => {
      const { cookie } = await signUp('ada@example.com');

      expect((await request(`/api/v1/urls?${query}`, cookie)).status).toBe(400);
    },
  );
});

describe('GET /api/v1/urls/summary', () => {
  it('counts links by status for the caller only', async () => {
    const ada = await signUp('ada@example.com');
    const grace = await signUp('grace@example.com');
    const base = { ownerUserId: ada.userId };
    await insertUrl(db, base);
    await insertUrl(db, { ...base, expiresAt: inHours(5) });
    await insertUrl(db, { ...base, isActive: false });
    await insertUrl(db, { ...base, expiresAt: inHours(-5) });
    await insertUrl(db, { ownerUserId: grace.userId });

    const response = await request('/api/v1/urls/summary', ada.cookie);

    expect(urlSummaryResponseSchema.parse(await response.json()).data).toEqual({
      totalLinks: 4,
      totalClicks: 0,
      activeLinks: 2,
      disabledLinks: 1,
      expiredLinks: 1,
    });
  });

  it('returns zeros for an empty account and 401 without a session', async () => {
    const { cookie } = await signUp('ada@example.com');

    const empty = await request('/api/v1/urls/summary', cookie);
    expect(urlSummaryResponseSchema.parse(await empty.json()).data.totalLinks).toBe(0);
    expect((await request('/api/v1/urls/summary', undefined)).status).toBe(401);
  });
});

describe('GET /api/v1/urls/:id', () => {
  it('returns the owner’s link', async () => {
    const { cookie, userId } = await signUp('ada@example.com');
    const url = await insertUrl(db, { ownerUserId: userId, shortCode: 'mine001' });

    const response = await request(`/api/v1/urls/${url.id}`, cookie);

    expect(response.status).toBe(200);
    expect(urlResponseSchema.parse(await response.json()).data.shortCode).toBe('mine001');
  });

  it.each([
    ['belongs to someone else', (otherId: string) => otherId],
    ['does not exist', () => NO_SUCH_ID],
    ['is not a valid id', () => 'not-a-uuid'],
  ])('answers 404 when the link %s, revealing nothing', async (_label, pickId) => {
    const ada = await signUp('ada@example.com');
    const grace = await signUp('grace@example.com');
    const others = await insertUrl(db, { ownerUserId: grace.userId });

    const response = await request(`/api/v1/urls/${pickId(others.id)}`, ada.cookie);

    expect(response.status).toBe(404);
    expect(apiErrorSchema.parse(await response.json()).error.code).toBe('URL_NOT_FOUND');
  });

  it('requires a session', async () => {
    const { userId } = await signUp('ada@example.com');
    const url = await insertUrl(db, { ownerUserId: userId });

    expect((await request(`/api/v1/urls/${url.id}`, undefined)).status).toBe(401);
  });
});

describe('PATCH /api/v1/urls/:id', () => {
  async function setup() {
    const { cookie, userId } = await signUp('ada@example.com');
    const url = await insertUrl(db, {
      ownerUserId: userId,
      shortCode: 'edit001',
      originalUrl: 'https://example.com/before',
    });
    return { cookie, userId, url };
  }

  it('changes the destination and the redirect follows immediately', async () => {
    const { cookie, url } = await setup();

    const response = await patch(url.id, cookie, { originalUrl: ' https://example.com/after ' });

    expect(response.status).toBe(200);
    expect(urlResponseSchema.parse(await response.json()).data.originalUrl).toBe(
      'https://example.com/after',
    );
    const redirect = await client.request('/edit001');
    expect(redirect.status).toBe(302);
    expect(redirect.headers.get('Location')).toBe('https://example.com/after');
  });

  it('disables and re-enables a link, with the redirect reflecting each change', async () => {
    const { cookie, url } = await setup();

    const disabled = await patch(url.id, cookie, { isActive: false });
    expect(urlResponseSchema.parse(await disabled.json()).data.status).toBe('disabled');
    expect((await client.request('/edit001')).status).toBe(404);

    const enabled = await patch(url.id, cookie, { isActive: true });
    expect(urlResponseSchema.parse(await enabled.json()).data.status).toBe('active');
    expect((await client.request('/edit001')).status).toBe(302);
  });

  it('sets and clears an expiry', async () => {
    const { cookie, url } = await setup();
    const expiresAt = inHours(48).toISOString();

    const set = urlResponseSchema.parse(await (await patch(url.id, cookie, { expiresAt })).json());
    expect(set.data.expiresAt).toBe(expiresAt);

    const cleared = urlResponseSchema.parse(
      await (await patch(url.id, cookie, { expiresAt: null })).json(),
    );
    expect(cleared.data.expiresAt).toBeNull();
  });

  it('leaves untouched fields alone', async () => {
    const { cookie, url } = await setup();

    await patch(url.id, cookie, { isActive: false });

    const [row] = await db.select().from(urls).where(eq(urls.id, url.id));
    expect(row?.originalUrl).toBe('https://example.com/before');
  });

  it('cannot change the short code', async () => {
    const { cookie, url } = await setup();

    const response = await patch(url.id, cookie, { isActive: true, shortCode: 'hijack1' });

    expect(urlResponseSchema.parse(await response.json()).data.shortCode).toBe('edit001');
  });

  it.each([
    ['an empty update', {}],
    ['only unknown fields', { colour: 'red' }],
    ['a non-http destination', { originalUrl: 'javascript:alert(1)' }],
    ['an expiry in the past', { expiresAt: '2000-01-01T00:00:00Z' }],
    ['a link back to this service', { originalUrl: 'https://sho.rt/abc1234' }],
  ])('rejects %s and changes nothing', async (_label, body) => {
    const { cookie, url } = await setup();

    const response = await patch(url.id, cookie, body);

    expect(response.status).toBe(400);
    const [row] = await db.select().from(urls).where(eq(urls.id, url.id));
    expect(row?.originalUrl).toBe('https://example.com/before');
    expect(row?.isActive).toBe(true);
  });

  it("refuses to edit someone else's link and leaves it untouched", async () => {
    const { url } = await setup();
    const grace = await signUp('grace@example.com');

    const response = await patch(url.id, grace.cookie, {
      originalUrl: 'https://evil.example/phish',
      isActive: false,
    });

    expect(response.status).toBe(404);
    const [row] = await db.select().from(urls).where(eq(urls.id, url.id));
    expect(row?.originalUrl).toBe('https://example.com/before');
    expect(row?.isActive).toBe(true);
  });

  it('lets a guest manage their own links but not a user’s', async () => {
    const guest = await createGuestLinks(client, 1);
    const [guestUrl] = await db.select().from(urls);
    const { url: usersUrl } = await setup();

    const own = await patch(guestUrl?.id ?? '', guest.guestCookie, { isActive: false });
    const foreign = await patch(usersUrl.id, guest.guestCookie, { isActive: false });

    expect(own.status).toBe(200);
    expect(foreign.status).toBe(404);
  });

  it('requires a session and rejects foreign origins', async () => {
    const { cookie, url } = await setup();

    expect((await patch(url.id, undefined, { isActive: false })).status).toBe(401);
    const crossOrigin = await client.request(
      `/api/v1/urls/${url.id}`,
      jsonRequest(
        'PATCH',
        { isActive: false },
        { ...cookieHeader(cookie), Origin: 'https://evil.example' },
      ),
    );
    expect(crossOrigin.status).toBe(403);
  });

  it('is subject to the write rate limit', async () => {
    const { cookie, url } = await setup();
    const limited = createTestClient(db, {
      WRITE_RATE_LIMITER: { limit: () => Promise.resolve({ success: false }) },
    });

    const response = await limited.request(
      `/api/v1/urls/${url.id}`,
      jsonRequest('PATCH', { isActive: false }, cookieHeader(cookie)),
    );

    expect(response.status).toBe(429);
  });
});

describe('DELETE /api/v1/urls/:id', () => {
  it('removes the link everywhere and cascades its click events', async () => {
    const { cookie, userId } = await signUp('ada@example.com');
    const url = await insertUrl(db, { ownerUserId: userId, shortCode: 'gone001' });
    await db.insert(clickEvents).values({ urlId: url.id });

    const response = await del(url.id, cookie);

    expect(response.status).toBe(204);
    expect(await listAs(cookie)).toHaveLength(0);
    expect((await client.request('/gone001')).status).toBe(404);
    expect(await db.select().from(clickEvents)).toHaveLength(0);
  });

  it('answers 404 the second time', async () => {
    const { cookie, userId } = await signUp('ada@example.com');
    const url = await insertUrl(db, { ownerUserId: userId });
    await del(url.id, cookie);

    expect((await del(url.id, cookie)).status).toBe(404);
  });

  it("refuses to delete someone else's link", async () => {
    const ada = await signUp('ada@example.com');
    const grace = await signUp('grace@example.com');
    const url = await insertUrl(db, { ownerUserId: ada.userId });

    const response = await del(url.id, grace.cookie);

    expect(response.status).toBe(404);
    expect(await db.select().from(urls).where(eq(urls.id, url.id))).toHaveLength(1);
  });

  it('lets a guest delete their own link only', async () => {
    const guest = await createGuestLinks(client, 2);
    const [first, second] = await db.select().from(urls);
    const { userId } = await signUp('ada@example.com');
    const usersUrl = await insertUrl(db, { ownerUserId: userId });

    expect((await del(first?.id ?? '', guest.guestCookie)).status).toBe(204);
    expect((await del(usersUrl.id, guest.guestCookie)).status).toBe(404);
    expect(
      await db
        .select()
        .from(urls)
        .where(eq(urls.id, second?.id ?? '')),
    ).toHaveLength(1);
    expect(await db.select().from(urls).where(eq(urls.id, usersUrl.id))).toHaveLength(1);
  });

  it('requires a session', async () => {
    const { userId } = await signUp('ada@example.com');
    const url = await insertUrl(db, { ownerUserId: userId });

    expect((await del(url.id, undefined)).status).toBe(401);
  });
});
