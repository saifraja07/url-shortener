import { eq } from 'drizzle-orm';
import { afterAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { clickEvents, dailyUrlStats } from '../src/db/schema';
import { buildClickEvent } from '../src/modules/analytics/click-event';
import { MAX_RECORD_ATTEMPTS, recordClick } from '../src/modules/analytics/analytics.service';
import { utcDateString } from '../src/modules/analytics/date-range';
import { withTransactionHook } from './helpers/database-hooks';
import { insertAnonymousSession, insertUrl } from './helpers/factories';
import { createTestClient } from './helpers/test-app';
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

async function seedLink(values: Parameters<typeof insertUrl>[1] = {}) {
  const session = await insertAnonymousSession(db);
  return insertUrl(db, { ownerAnonymousSessionId: session.id, shortCode: 'abc1234', ...values });
}

async function click(
  path: string,
  headers: Record<string, string> = { 'User-Agent': USER_AGENTS.chromeMac },
  country?: string,
) {
  const response = await client.request(
    path,
    { headers, redirect: 'manual' },
    country ? { country } : {},
  );
  await client.settle();
  return response;
}

describe('recording a click through the redirect', () => {
  it('stores only coarse attributes and bumps the daily counter', async () => {
    const url = await seedLink();

    const response = await click(
      '/abc1234',
      {
        'User-Agent': USER_AGENTS.chromeMac,
        Referer: 'https://www.Twitter.com/someone/status/1?utm=x',
      },
      'DE',
    );

    expect(response.status).toBe(302);
    const [event] = await db.select().from(clickEvents);
    expect(event).toMatchObject({
      urlId: url.id,
      referrer: 'twitter.com',
      deviceCategory: 'desktop',
      browser: 'Chrome',
      operatingSystem: 'macOS',
      countryCode: 'DE',
    });
    const [daily] = await db.select().from(dailyUrlStats);
    expect(daily).toMatchObject({
      urlId: url.id,
      statDate: utcDateString(new Date()),
      clickCount: 1,
    });
  });

  it('accumulates clicks on the same day and keeps one row per link and day', async () => {
    await seedLink();

    await click('/abc1234');
    await click('/abc1234', { 'User-Agent': USER_AGENTS.iphoneSafari });
    await click('/abc1234');

    expect(await db.select().from(clickEvents)).toHaveLength(3);
    const daily = await db.select().from(dailyUrlStats);
    expect(daily).toHaveLength(1);
    expect(daily[0]?.clickCount).toBe(3);
  });

  it('records direct visits with no referrer and no country', async () => {
    await seedLink();

    await click('/abc1234');

    const [event] = await db.select().from(clickEvents);
    expect(event?.referrer).toBeNull();
    expect(event?.countryCode).toBeNull();
  });

  it('treats this service’s own pages as direct traffic', async () => {
    await seedLink();

    await click('/abc1234', {
      'User-Agent': USER_AGENTS.chromeMac,
      Referer: 'https://sho.rt/dashboard',
    });

    expect((await db.select().from(clickEvents))[0]?.referrer).toBeNull();
  });

  it.each(['googlebot', 'slackLinkPreview', 'facebookPreview', 'curl'] as const)(
    'does not count %s as a click, yet still redirects it',
    async (agent) => {
      await seedLink();

      const response = await click('/abc1234', { 'User-Agent': USER_AGENTS[agent] });

      expect(response.status).toBe(302);
      expect(await db.select().from(clickEvents)).toHaveLength(0);
      expect(await db.select().from(dailyUrlStats)).toHaveLength(0);
    },
  );

  it('does not count a request without any User-Agent', async () => {
    await seedLink();

    await click('/abc1234', {});

    expect(await db.select().from(clickEvents)).toHaveLength(0);
  });

  it('does not count HEAD requests', async () => {
    await seedLink();

    const response = await client.request('/abc1234', {
      method: 'HEAD',
      headers: { 'User-Agent': USER_AGENTS.chromeMac },
    });
    await client.settle();

    expect(response.status).toBe(302);
    expect(await db.select().from(clickEvents)).toHaveLength(0);
  });

  it.each([
    ['an unknown code', () => Promise.resolve(), '/nope123', 404],
    [
      'a disabled link',
      async () => seedLink({ shortCode: 'off0001', isActive: false }),
      '/off0001',
      404,
    ],
    [
      'an expired link',
      async () => seedLink({ shortCode: 'old0001', expiresAt: new Date(Date.now() - 1000) }),
      '/old0001',
      410,
    ],
  ])('does not count %s', async (_label, seed, path, status) => {
    await seed();

    const response = await click(path);

    expect(response.status).toBe(status);
    expect(await db.select().from(clickEvents)).toHaveLength(0);
  });

  it('never sets cookies or exposes tracking identifiers on the redirect', async () => {
    await seedLink();

    const response = await click('/abc1234');

    expect(response.headers.get('Set-Cookie')).toBeNull();
  });
});

describe('recording is isolated from the redirect', () => {
  it('answers before the click is stored and closes the connection only afterwards', async () => {
    await seedLink();
    const timeline: string[] = [];
    let release: () => void = () => undefined;
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    const slowDb = withTransactionHook(db, async (proceed) => {
      await gate;
      const result = await proceed();
      timeline.push('click-written');
      return result;
    });
    const slowClient = createTestClient(slowDb, {}, undefined, {
      databaseProvider: () => ({
        db: slowDb,
        close: () => {
          timeline.push('connection-closed');
          return Promise.resolve();
        },
      }),
    });

    const response = await slowClient.request('/abc1234', {
      headers: { 'User-Agent': USER_AGENTS.chromeMac },
    });

    // The visitor already has their redirect while the write is still blocked.
    expect(response.status).toBe(302);
    expect(await db.select().from(clickEvents)).toHaveLength(0);
    expect(timeline).toEqual([]);

    release();
    await slowClient.settle();

    expect(await db.select().from(clickEvents)).toHaveLength(1);
    expect(timeline).toEqual(['click-written', 'connection-closed']);
  });

  it('still redirects when recording keeps failing, and logs the failure', async () => {
    await seedLink();
    const errorLog = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    let attempts = 0;
    const brokenDb = withTransactionHook(db, () => {
      attempts += 1;
      return Promise.reject(new Error('database unreachable'));
    });
    const brokenClient = createTestClient(brokenDb);

    const response = await brokenClient.request('/abc1234', {
      headers: { 'User-Agent': USER_AGENTS.chromeMac },
    });
    await brokenClient.settle();

    expect(response.status).toBe(302);
    expect(response.headers.get('Location')).toBe('https://example.com/page');
    expect(attempts).toBe(MAX_RECORD_ATTEMPTS);
    expect(errorLog).toHaveBeenCalledWith(
      'Failed to record click',
      expect.objectContaining({ attempt: MAX_RECORD_ATTEMPTS }),
    );
    expect(await db.select().from(clickEvents)).toHaveLength(0);
  });
});

describe('recordClick', () => {
  function clickFor(urlId: string, now = new Date()) {
    const event = buildClickEvent({
      urlId,
      userAgent: USER_AGENTS.chromeMac,
      referer: undefined,
      country: undefined,
      ownHosts: [],
      now,
    });
    if (!event) throw new Error('Expected a countable click');
    return event;
  }

  it('retries once after a transient failure and then succeeds', async () => {
    const url = await seedLink();
    let attempts = 0;
    const flakyDb = withTransactionHook(db, (proceed) => {
      attempts += 1;
      return attempts === 1 ? Promise.reject(new Error('connection reset')) : proceed();
    });

    const stored = await recordClick(flakyDb, clickFor(url.id));

    expect(stored).toBe(true);
    expect(attempts).toBe(2);
    expect(await db.select().from(clickEvents)).toHaveLength(1);
  });

  it('does not retry a permanent failure such as a link deleted a moment ago', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    let attempts = 0;
    const countingDb = withTransactionHook(db, (proceed) => {
      attempts += 1;
      return proceed();
    });

    const stored = await recordClick(countingDb, clickFor('00000000-0000-4000-8000-000000000000'));

    expect(stored).toBe(false);
    expect(attempts).toBe(1);
    expect(await db.select().from(dailyUrlStats)).toHaveLength(0);
  });

  it('stores the event and the daily counter together or not at all', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const url = await seedLink();
    const now = new Date();
    // The counter is already at the integer limit, so the second statement (the increment) fails
    // AFTER the event insert has succeeded.
    await db.insert(dailyUrlStats).values({
      urlId: url.id,
      statDate: utcDateString(now),
      clickCount: 2_147_483_647,
    });

    const stored = await recordClick(db, clickFor(url.id, now));

    expect(stored).toBe(false);
    expect(await db.select().from(clickEvents)).toHaveLength(0);
    const [daily] = await db.select().from(dailyUrlStats).where(eq(dailyUrlStats.urlId, url.id));
    expect(daily?.clickCount).toBe(2_147_483_647);
  });

  it('assigns clicks to the UTC day of the click, at the day boundary', async () => {
    const url = await seedLink();

    await recordClick(db, clickFor(url.id, new Date('2026-12-04T23:59:59.999Z')));
    await recordClick(db, clickFor(url.id, new Date('2026-12-05T00:00:00.000Z')));

    const daily = await db.select().from(dailyUrlStats).orderBy(dailyUrlStats.statDate);
    expect(daily.map((row) => [row.statDate, row.clickCount])).toEqual([
      ['2026-12-04', 1],
      ['2026-12-05', 1],
    ]);
  });

  it('is safe under concurrent clicks: no lost updates', async () => {
    const url = await seedLink();
    const now = new Date();

    await Promise.all(Array.from({ length: 10 }, () => recordClick(db, clickFor(url.id, now))));

    const [daily] = await db.select().from(dailyUrlStats);
    expect(daily?.clickCount).toBe(10);
    expect(await db.select().from(clickEvents)).toHaveLength(10);
  });
});
