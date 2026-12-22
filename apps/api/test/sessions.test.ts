import { eq } from 'drizzle-orm';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import {
  apiErrorSchema,
  sessionListResponseSchema,
  type SessionResource,
} from '@url-shortener/shared';
import { authSessions } from '../src/db/schema';
import { SESSION_TOUCH_INTERVAL_MS, isSessionTouchDue } from '../src/modules/auth/auth.service';
import { describeDevice } from '../src/lib/user-agent-classifier';
import { isCookieCleared } from './helpers/auth-requests';
import { authed, signIn, signUp, whoAmI } from './helpers/account-requests';
import { cookieHeader } from './helpers/auth-requests';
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

const SESSIONS = '/api/v1/auth/sessions';
const NO_SUCH_ID = '00000000-0000-4000-8000-000000000000';
const HOUR_MS = 3_600_000;

async function listSessions(cookie: string | undefined): Promise<SessionResource[]> {
  const response = await client.request(SESSIONS, { headers: cookieHeader(cookie) });
  expect(response.status).toBe(200);
  return sessionListResponseSchema.parse(await response.json()).data;
}

async function threeDevices() {
  const mac = await signUp(client, db, 'ada@example.com', USER_AGENTS.chromeMac);
  const phone = await signIn(client, 'ada@example.com', undefined, USER_AGENTS.iphoneSafari);
  const bare = await signIn(client, 'ada@example.com');
  return { mac, phone, bare };
}

describe('describeDevice', () => {
  it.each([
    [USER_AGENTS.chromeMac, 'Chrome on macOS'],
    [USER_AGENTS.iphoneSafari, 'Safari on iOS'],
    [USER_AGENTS.firefoxLinux, 'Firefox on Linux'],
    [USER_AGENTS.androidChrome, 'Chrome on Android'],
    [undefined, 'Unknown device'],
    ['', 'Unknown device'],
    [USER_AGENTS.curl, 'Unknown device'],
    [USER_AGENTS.googlebot, 'Unknown device'],
  ])('labels %j as %s', (userAgent, expected) => {
    expect(describeDevice(userAgent)).toBe(expected);
  });

  it('never exceeds the stored length', () => {
    expect(
      describeDevice(`Mozilla/5.0 (X11; Linux x86_64) ${'A'.repeat(500)}/1.0`).length,
    ).toBeLessThanOrEqual(100);
  });
});

describe('GET /api/v1/auth/sessions', () => {
  it('lists every live sign-in with a readable device and marks the current one', async () => {
    const { mac, phone } = await threeDevices();

    const sessions = await listSessions(phone.cookie);

    expect(sessions).toHaveLength(3);
    expect(sessions.map((session) => session.deviceLabel).sort()).toEqual([
      'Chrome on macOS',
      'Safari on iOS',
      'Unknown device',
    ]);
    const current = sessions.filter((session) => session.isCurrent);
    expect(current).toHaveLength(1);
    expect(current[0]?.deviceLabel).toBe('Safari on iOS');
    expect(
      await listSessions(mac.cookie).then((list) => list.find((s) => s.isCurrent)?.deviceLabel),
    ).toBe('Chrome on macOS');
  });

  it('shows the most recently used first', async () => {
    const { mac } = await threeDevices();
    const rows = await db.select().from(authSessions);
    const oldest = rows.find((row) => row.deviceLabel === 'Chrome on macOS');
    await db
      .update(authSessions)
      .set({ lastUsedAt: new Date(Date.now() + 5 * 60_000) })
      .where(eq(authSessions.id, oldest?.id ?? ''));

    const sessions = await listSessions(mac.cookie);

    expect(sessions[0]?.deviceLabel).toBe('Chrome on macOS');
  });

  it('exposes no token material and stores no raw user agent or IP', async () => {
    const { mac } = await threeDevices();
    const token = mac.cookie.split('=')[1] ?? '';

    const text = await (
      await client.request(SESSIONS, { headers: cookieHeader(mac.cookie) })
    ).text();

    expect(text).not.toContain(token);
    expect(text).not.toMatch(/[0-9a-f]{64}/); // a SHA-256 token hash
    expect(text).not.toMatch(/Mozilla|tokenHash|token_hash/i);
    for (const row of await db.select().from(authSessions)) {
      expect(row.deviceLabel).not.toMatch(/Mozilla|\d+\.\d+\.\d+\.\d+/);
    }
  });

  it("leaves out expired sessions and other people's", async () => {
    const { mac } = await threeDevices();
    await signUp(client, db, 'grace@example.com');
    await db
      .update(authSessions)
      .set({ createdAt: new Date(0), expiresAt: new Date(1000) })
      .where(eq(authSessions.deviceLabel, 'Unknown device'));

    const sessions = await listSessions(mac.cookie);

    expect(sessions).toHaveLength(2);
    expect(sessions.map((session) => session.deviceLabel)).not.toContain('Unknown device');
  });

  it('requires a session', async () => {
    expect((await client.request(SESSIONS)).status).toBe(401);
  });
});

describe('DELETE /api/v1/auth/sessions/:id', () => {
  it('signs out another device and leaves this one alone', async () => {
    const { mac, phone } = await threeDevices();
    const phoneSession = (await listSessions(mac.cookie)).find(
      (s) => s.deviceLabel === 'Safari on iOS',
    );

    const response = await authed(
      client,
      'DELETE',
      `${SESSIONS}/${phoneSession?.id ?? ''}`,
      mac.cookie,
    );

    expect(response.status).toBe(204);
    expect(isCookieCleared(response, 'session')).toBe(false);
    expect((await whoAmI(client, phone.cookie)).status).toBe(401);
    expect((await whoAmI(client, mac.cookie)).status).toBe(200);
  });

  it('is the same as signing out when it targets the current session', async () => {
    const { mac } = await threeDevices();
    const current = (await listSessions(mac.cookie)).find((s) => s.isCurrent);

    const response = await authed(client, 'DELETE', `${SESSIONS}/${current?.id ?? ''}`, mac.cookie);

    expect(response.status).toBe(204);
    expect(isCookieCleared(response, 'session')).toBe(true);
    expect((await whoAmI(client, mac.cookie)).status).toBe(401);
  });

  it("cannot revoke someone else's session, and says nothing about whether it exists", async () => {
    const ada = await signUp(client, db, 'ada@example.com');
    const grace = await signUp(client, db, 'grace@example.com');
    const graceSession = (await listSessions(grace.cookie))[0];

    const response = await authed(
      client,
      'DELETE',
      `${SESSIONS}/${graceSession?.id ?? ''}`,
      ada.cookie,
    );

    expect(response.status).toBe(404);
    expect((await whoAmI(client, grace.cookie)).status).toBe(200);
  });

  it.each([NO_SUCH_ID, 'not-a-uuid'])('answers 404 for %s', async (id) => {
    const { cookie } = await signUp(client, db, 'ada@example.com');

    const response = await authed(client, 'DELETE', `${SESSIONS}/${id}`, cookie);

    expect(response.status).toBe(404);
    expect(apiErrorSchema.parse(await response.json()).error.code).toBe('NOT_FOUND');
  });

  it('requires a session', async () => {
    expect((await authed(client, 'DELETE', `${SESSIONS}/${NO_SUCH_ID}`, undefined)).status).toBe(
      401,
    );
  });
});

describe('DELETE /api/v1/auth/sessions (all others)', () => {
  it('signs out every other device, keeping the current one', async () => {
    const { mac, phone, bare } = await threeDevices();
    const grace = await signUp(client, db, 'grace@example.com');

    const response = await authed(client, 'DELETE', SESSIONS, mac.cookie);

    expect(response.status).toBe(204);
    expect((await whoAmI(client, mac.cookie)).status).toBe(200);
    expect((await whoAmI(client, phone.cookie)).status).toBe(401);
    expect((await whoAmI(client, bare.cookie)).status).toBe(401);
    expect(await listSessions(mac.cookie)).toHaveLength(1);
    expect((await whoAmI(client, grace.cookie)).status).toBe(200);
  });

  it('requires a session', async () => {
    expect((await authed(client, 'DELETE', SESSIONS, undefined)).status).toBe(401);
  });
});

describe('keeping "last active" fresh without a write per request', () => {
  it('knows when a refresh is due', () => {
    const now = new Date('2026-12-05T12:00:00Z');

    expect(isSessionTouchDue(new Date(now.getTime() - SESSION_TOUCH_INTERVAL_MS), now)).toBe(true);
    expect(isSessionTouchDue(new Date(now.getTime() - SESSION_TOUCH_INTERVAL_MS + 1), now)).toBe(
      false,
    );
    expect(isSessionTouchDue(now, now)).toBe(false);
  });

  it('refreshes a stale session in the background after the response', async () => {
    const { cookie } = await signUp(client, db, 'ada@example.com');
    const stale = new Date(Date.now() - 2 * HOUR_MS);
    await db.update(authSessions).set({ lastUsedAt: stale });

    const response = await whoAmI(client, cookie);
    await client.settle();

    expect(response.status).toBe(200);
    const [row] = await db.select().from(authSessions);
    expect(row?.lastUsedAt.getTime()).toBeGreaterThan(Date.now() - 60_000);
  });

  it('leaves a recently used session untouched', async () => {
    const { cookie } = await signUp(client, db, 'ada@example.com');
    const recent = new Date(Date.now() - 10 * 60_000);
    await db.update(authSessions).set({ lastUsedAt: recent });

    await whoAmI(client, cookie);
    await client.settle();

    expect((await db.select().from(authSessions))[0]?.lastUsedAt.getTime()).toBe(recent.getTime());
  });
});
