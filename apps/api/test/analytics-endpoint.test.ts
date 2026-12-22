import { eq } from 'drizzle-orm';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import {
  apiErrorSchema,
  listUrlsResponseSchema,
  urlAnalyticsResponseSchema,
  urlResponseSchema,
  urlSummaryResponseSchema,
  type UrlAnalytics,
} from '@url-shortener/shared';
import { clickEvents, users } from '../src/db/schema';
import { getUrlAnalytics, recordClick } from '../src/modules/analytics/analytics.service';
import { buildClickEvent } from '../src/modules/analytics/click-event';
import { utcDateString } from '../src/modules/analytics/date-range';
import { cookieHeader, createGuestLinks, registerAndGetSession } from './helpers/auth-requests';
import { insertAnonymousSession, insertUrl } from './helpers/factories';
import { createTestClient, jsonRequest } from './helpers/test-app';
import { createTestDatabase } from './helpers/test-database';
import { USER_AGENTS } from './helpers/user-agents';

const testDatabase = await createTestDatabase();
const { db } = testDatabase;
const client = createTestClient(db);

beforeEach(async () => {
  await testDatabase.resetData();
});
afterAll(async () => {
  await testDatabase.close();
});

const DAY_MS = 86_400_000;
const NO_SUCH_ID = '00000000-0000-4000-8000-000000000000';

interface ClickSpec {
  /** How long before `now` the click happened. */
  daysAgo?: number;
  at?: Date;
  userAgent?: string;
  referer?: string;
  country?: string;
}

async function signUp(email: string) {
  const { cookie } = await registerAndGetSession(client, email);
  const [user] = await db.select().from(users).where(eq(users.email, email));
  if (!user) throw new Error('Expected the user to exist');
  return { cookie, userId: user.id };
}

async function seedClicks(urlId: string, specs: ClickSpec[]) {
  for (const spec of specs) {
    const event = buildClickEvent({
      urlId,
      userAgent: spec.userAgent ?? USER_AGENTS.chromeWindows,
      referer: spec.referer,
      country: spec.country,
      ownHosts: [],
      now: spec.at ?? new Date(Date.now() - (spec.daysAgo ?? 0) * DAY_MS),
    });
    if (!event) throw new Error('Expected a countable click');
    expect(await recordClick(db, event)).toBe(true);
  }
}

async function fetchAnalytics(
  urlId: string,
  cookie: string | undefined,
  query = '',
): Promise<UrlAnalytics> {
  const response = await client.request(`/api/v1/urls/${urlId}/analytics${query}`, {
    headers: cookieHeader(cookie),
  });
  expect(response.status).toBe(200);
  return urlAnalyticsResponseSchema.parse(await response.json()).data;
}

async function userWithLink() {
  const { cookie, userId } = await signUp('ada@example.com');
  const url = await insertUrl(db, { ownerUserId: userId, shortCode: 'mine001' });
  return { cookie, userId, url };
}

describe('GET /api/v1/urls/:id/analytics: access', () => {
  it('requires a session', async () => {
    const { url } = await userWithLink();

    expect((await client.request(`/api/v1/urls/${url.id}/analytics`)).status).toBe(401);
  });

  it.each([
    ['belongs to someone else', true],
    ['does not exist', false],
  ])('answers 404 when the link %s', async (_label, useOthersLink) => {
    const ada = await signUp('ada@example.com');
    const grace = await signUp('grace@example.com');
    const others = await insertUrl(db, { ownerUserId: grace.userId });
    await seedClicks(others.id, [{ daysAgo: 1 }]);

    const response = await client.request(
      `/api/v1/urls/${useOthersLink ? others.id : NO_SUCH_ID}/analytics`,
      { headers: cookieHeader(ada.cookie) },
    );

    expect(response.status).toBe(404);
    expect(apiErrorSchema.parse(await response.json()).error.code).toBe('URL_NOT_FOUND');
  });

  it('answers 404 for a malformed id', async () => {
    const { cookie } = await userWithLink();

    const response = await client.request('/api/v1/urls/not-a-uuid/analytics', {
      headers: cookieHeader(cookie),
    });

    expect(response.status).toBe(404);
  });

  it('lets a guest read analytics for their own link', async () => {
    const guest = await createGuestLinks(client, 1);
    const [row] = await db.query.urls.findMany();
    if (!row) throw new Error('Expected a link');
    await seedClicks(row.id, [{ daysAgo: 0 }]);

    expect((await fetchAnalytics(row.id, guest.guestCookie)).totalClicks).toBe(1);
  });

  it('is gone once the link is deleted', async () => {
    const { cookie, url } = await userWithLink();
    await seedClicks(url.id, [{ daysAgo: 0 }]);
    await client.request(`/api/v1/urls/${url.id}`, jsonRequest('DELETE', {}, cookieHeader(cookie)));

    const response = await client.request(`/api/v1/urls/${url.id}/analytics`, {
      headers: cookieHeader(cookie),
    });

    expect(response.status).toBe(404);
    expect(await db.select().from(clickEvents)).toHaveLength(0);
  });
});

describe('GET /api/v1/urls/:id/analytics: ranges', () => {
  it.each([
    ['', 30],
    ['?days=7', 7],
    ['?days=30', 30],
    ['?days=90', 90],
  ])('returns a zero-filled daily series for %j', async (query, expectedDays) => {
    const { cookie, url } = await userWithLink();

    const analytics = await fetchAnalytics(url.id, cookie, query);

    expect(analytics.range.days).toBe(expectedDays);
    expect(analytics.daily).toHaveLength(expectedDays);
    expect(analytics.daily.every((day) => day.clicks === 0)).toBe(true);
    expect(analytics.daily.at(-1)?.date).toBe(utcDateString(new Date()));
    expect(analytics.daily.map((day) => day.date)).toEqual(
      [...analytics.daily.map((day) => day.date)].sort(),
    );
  });

  it.each(['days=5', 'days=abc', 'days=0', 'days=365'])('rejects %s', async (query) => {
    const { cookie, url } = await userWithLink();

    const response = await client.request(`/api/v1/urls/${url.id}/analytics?${query}`, {
      headers: cookieHeader(cookie),
    });

    expect(response.status).toBe(400);
  });

  it('returns zeros and empty breakdowns for a link nobody has clicked', async () => {
    const { cookie, url } = await userWithLink();

    const analytics = await fetchAnalytics(url.id, cookie);

    expect(analytics).toMatchObject({
      totalClicks: 0,
      clicksInRange: 0,
      devices: [],
      browsers: [],
      operatingSystems: [],
      referrers: [],
      countries: [],
    });
  });

  it('separates all-time totals from the selected range', async () => {
    const { cookie, url } = await userWithLink();
    await seedClicks(url.id, [
      { daysAgo: 0 },
      { daysAgo: 2 },
      { daysAgo: 2 },
      { daysAgo: 20, userAgent: USER_AGENTS.firefoxLinux },
      { daysAgo: 100, userAgent: USER_AGENTS.iphoneSafari },
    ]);

    const week = await fetchAnalytics(url.id, cookie, '?days=7');
    const month = await fetchAnalytics(url.id, cookie, '?days=30');
    const quarter = await fetchAnalytics(url.id, cookie, '?days=90');

    expect([week.clicksInRange, month.clicksInRange, quarter.clicksInRange]).toEqual([3, 4, 4]);
    expect([week.totalClicks, month.totalClicks, quarter.totalClicks]).toEqual([5, 5, 5]);
    expect(week.daily.at(-1)?.clicks).toBe(1);
    expect(week.daily.reduce((sum, day) => sum + day.clicks, 0)).toBe(week.clicksInRange);
    // Breakdowns describe the range only: the 100-day-old iPhone click is not in any of them.
    expect(quarter.browsers.map((item) => item.label)).not.toContain('Safari');
    expect(week.browsers.map((item) => item.label)).not.toContain('Firefox');
    expect(month.browsers.map((item) => item.label)).toContain('Firefox');
  });
});

describe('GET /api/v1/urls/:id/analytics: breakdowns', () => {
  it('counts devices, browsers, systems, referrers and countries, most common first', async () => {
    const { cookie, url } = await userWithLink();
    await seedClicks(url.id, [
      ...Array.from({ length: 3 }, () => ({ referer: 'https://www.twitter.com/a', country: 'US' })),
      ...Array.from({ length: 2 }, () => ({
        userAgent: USER_AGENTS.iphoneSafari,
        referer: 'https://news.ycombinator.com/item?id=1',
        country: 'US',
      })),
      { userAgent: USER_AGENTS.firefoxLinux, country: 'DE' },
    ]);

    const analytics = await fetchAnalytics(url.id, cookie);

    expect(analytics.devices).toEqual([
      { label: 'desktop', clicks: 4 },
      { label: 'mobile', clicks: 2 },
    ]);
    expect(analytics.browsers).toEqual([
      { label: 'Chrome', clicks: 3 },
      { label: 'Safari', clicks: 2 },
      { label: 'Firefox', clicks: 1 },
    ]);
    expect(analytics.operatingSystems).toEqual([
      { label: 'Windows', clicks: 3 },
      { label: 'iOS', clicks: 2 },
      { label: 'Linux', clicks: 1 },
    ]);
    expect(analytics.referrers).toEqual([
      { label: 'twitter.com', clicks: 3 },
      { label: 'news.ycombinator.com', clicks: 2 },
      { label: null, clicks: 1 },
    ]);
    expect(analytics.countries).toEqual([
      { label: 'US', clicks: 5 },
      { label: 'DE', clicks: 1 },
    ]);
  });

  it('breaks ties alphabetically so the order is stable', async () => {
    const { cookie, url } = await userWithLink();
    await seedClicks(url.id, [
      { referer: 'https://b.example.com/' },
      { referer: 'https://a.example.com/' },
    ]);

    const analytics = await fetchAnalytics(url.id, cookie);

    expect(analytics.referrers.map((item) => item.label)).toEqual([
      'a.example.com',
      'b.example.com',
    ]);
  });

  it('returns at most ten rows per breakdown', async () => {
    const { cookie, url } = await userWithLink();
    await seedClicks(
      url.id,
      Array.from({ length: 12 }, (_, index) => ({
        referer: `https://r${String(index).padStart(2, '0')}.example.com/`,
      })),
    );

    const analytics = await fetchAnalytics(url.id, cookie);

    expect(analytics.referrers).toHaveLength(10);
  });

  it('never mixes in clicks from other links, whoever owns them', async () => {
    const { cookie, userId, url } = await userWithLink();
    const sibling = await insertUrl(db, { ownerUserId: userId, shortCode: 'sib0001' });
    const stranger = await insertUrl(db, {
      ownerAnonymousSessionId: (await insertAnonymousSession(db)).id,
    });
    await seedClicks(url.id, [{ daysAgo: 0 }]);
    await seedClicks(sibling.id, [{ daysAgo: 0 }, { daysAgo: 0 }]);
    await seedClicks(stranger.id, [{ daysAgo: 0 }, { daysAgo: 0 }, { daysAgo: 0 }]);

    const analytics = await fetchAnalytics(url.id, cookie);

    expect(analytics.totalClicks).toBe(1);
    expect(analytics.devices).toEqual([{ label: 'desktop', clicks: 1 }]);
  });
});

describe('analytics day boundaries (fixed clock)', () => {
  it('includes the first and last instants of the range and excludes the instant before', async () => {
    const owner = await insertAnonymousSession(db);
    const url = await insertUrl(db, { ownerAnonymousSessionId: owner.id });
    const now = new Date('2026-12-04T12:00:00.000Z');
    await seedClicks(url.id, [
      { at: new Date('2026-11-27T23:59:59.999Z'), userAgent: USER_AGENTS.firefoxLinux },
      { at: new Date('2026-11-28T00:00:00.000Z') },
      { at: new Date('2026-12-04T23:59:59.999Z') },
    ]);

    const analytics = await getUrlAnalytics(db, url.id, 7, now);

    expect(analytics.range).toEqual({ days: 7, from: '2026-11-28', to: '2026-12-04' });
    expect(analytics.clicksInRange).toBe(2);
    expect(analytics.totalClicks).toBe(3);
    expect(analytics.daily[0]).toEqual({ date: '2026-11-28', clicks: 1 });
    expect(analytics.daily.at(-1)).toEqual({ date: '2026-12-04', clicks: 1 });
    expect(analytics.browsers).toEqual([{ label: 'Chrome', clicks: 2 }]);
  });
});

describe('click counts on links and the dashboard summary', () => {
  it('end to end: real redirects show up in analytics, the list, the link and the summary', async () => {
    const { cookie, userId } = await signUp('ada@example.com');
    const popular = await insertUrl(db, { ownerUserId: userId, shortCode: 'pop0001' });
    await insertUrl(db, { ownerUserId: userId, shortCode: 'quiet01' });
    const grace = await signUp('grace@example.com');
    const others = await insertUrl(db, { ownerUserId: grace.userId, shortCode: 'oth0001' });

    for (const code of ['pop0001', 'pop0001', 'pop0001', 'oth0001']) {
      await client.request(`/${code}`, { headers: { 'User-Agent': USER_AGENTS.chromeMac } });
    }
    await client.settle();

    const analytics = await fetchAnalytics(popular.id, cookie);
    expect(analytics).toMatchObject({ totalClicks: 3, clicksInRange: 3 });

    const list = listUrlsResponseSchema.parse(
      await (await client.request('/api/v1/urls', { headers: cookieHeader(cookie) })).json(),
    );
    expect(Object.fromEntries(list.data.map((url) => [url.shortCode, url.clickCount]))).toEqual({
      pop0001: 3,
      quiet01: 0,
    });

    const single = urlResponseSchema.parse(
      await (
        await client.request(`/api/v1/urls/${popular.id}`, { headers: cookieHeader(cookie) })
      ).json(),
    );
    expect(single.data.clickCount).toBe(3);

    const edited = await client.request(
      `/api/v1/urls/${popular.id}`,
      jsonRequest('PATCH', { isActive: true }, cookieHeader(cookie)),
    );
    expect(urlResponseSchema.parse(await edited.json()).data.clickCount).toBe(3);

    const summary = urlSummaryResponseSchema.parse(
      await (
        await client.request('/api/v1/urls/summary', { headers: cookieHeader(cookie) })
      ).json(),
    );
    // Grace's click on her own link is not part of Ada's total.
    expect(summary.data.totalClicks).toBe(3);
    expect(others.id).not.toBe(popular.id);
  });

  it('sums clicks across many days into one row per link, without duplicating links', async () => {
    const { cookie, userId } = await signUp('ada@example.com');
    const busy = await insertUrl(db, { ownerUserId: userId, shortCode: 'busy001' });
    await insertUrl(db, { ownerUserId: userId, shortCode: 'idle001' });
    await seedClicks(busy.id, [
      { daysAgo: 0 },
      { daysAgo: 0 },
      { daysAgo: 1 },
      { daysAgo: 5 },
      { daysAgo: 40 },
    ]);

    const response = await client.request('/api/v1/urls?pageSize=5', {
      headers: cookieHeader(cookie),
    });
    const list = listUrlsResponseSchema.parse(await response.json());

    expect(list.data).toHaveLength(2);
    expect(list.pagination.totalItems).toBe(2);
    expect(list.data.find((url) => url.shortCode === 'busy001')?.clickCount).toBe(5);
    expect(list.data.find((url) => url.shortCode === 'idle001')?.clickCount).toBe(0);
  });

  it('reports zero clicks on a freshly created link', async () => {
    const { cookie } = await signUp('ada@example.com');

    const response = await client.request(
      '/api/v1/urls',
      jsonRequest('POST', { originalUrl: 'https://example.com/new' }, cookieHeader(cookie)),
    );

    expect(urlResponseSchema.parse(await response.json()).data.clickCount).toBe(0);
  });
});
