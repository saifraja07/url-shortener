import { eq } from 'drizzle-orm';
import { afterAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { apiErrorSchema, currentUserResponseSchema } from '@url-shortener/shared';
import {
  anonymousSessions,
  authSessions,
  clickEvents,
  dailyUrlStats,
  urls,
  users,
} from '../src/db/schema';
import { buildClickEvent } from '../src/modules/analytics/click-event';
import { recordClick } from '../src/modules/analytics/analytics.service';
import { createGuestLinks, isCookieCleared } from './helpers/auth-requests';
import { NEW_PASSWORD, PASSWORD, authed, signIn, signUp, whoAmI } from './helpers/account-requests';
import { insertUrl } from './helpers/factories';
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

const ME = '/api/v1/users/me';
const ME_PASSWORD = '/api/v1/users/me/password';

async function errorOf(response: Response) {
  return apiErrorSchema.parse(await response.json()).error;
}

describe('PATCH /api/v1/users/me: profile', () => {
  it('changes the display name without asking for a password', async () => {
    const { cookie } = await signUp(client, db, 'ada@example.com');

    const response = await authed(client, 'PATCH', ME, cookie, { displayName: '  Ada Lovelace ' });

    expect(response.status).toBe(200);
    expect(currentUserResponseSchema.parse(await response.json()).data.user.displayName).toBe(
      'Ada Lovelace',
    );
    const me = currentUserResponseSchema.parse(await (await whoAmI(client, cookie)).json());
    expect(me.data.user.displayName).toBe('Ada Lovelace');
  });

  it('clears the name when given null', async () => {
    const { cookie } = await signUp(client, db, 'ada@example.com');
    await authed(client, 'PATCH', ME, cookie, { displayName: 'Ada' });

    const response = await authed(client, 'PATCH', ME, cookie, { displayName: null });

    expect(currentUserResponseSchema.parse(await response.json()).data.user.displayName).toBeNull();
  });

  it.each([{}, { displayName: '' }, { displayName: '   ' }, { displayName: 'x'.repeat(61) }])(
    'rejects %j without changing anything',
    async (body) => {
      const { cookie } = await signUp(client, db, 'ada@example.com');

      const response = await authed(client, 'PATCH', ME, cookie, body);

      expect(response.status).toBe(400);
      expect((await errorOf(response)).code).toBe('VALIDATION_FAILED');
    },
  );

  it('never returns the password hash', async () => {
    const { cookie } = await signUp(client, db, 'ada@example.com');

    const text = await (await authed(client, 'PATCH', ME, cookie, { displayName: 'Ada' })).text();

    expect(text.toLowerCase()).not.toMatch(/hash|argon2|password/);
  });
});

describe('PATCH /api/v1/users/me: changing the email', () => {
  it('requires the current password', async () => {
    const { cookie } = await signUp(client, db, 'ada@example.com');

    const response = await authed(client, 'PATCH', ME, cookie, { email: 'new@example.com' });

    expect(response.status).toBe(400);
    expect((await errorOf(response)).details?.[0]?.path).toBe('currentPassword');
    expect((await db.select().from(users))[0]?.email).toBe('ada@example.com');
  });

  it('rejects a wrong password on the password field and changes nothing', async () => {
    const { cookie } = await signUp(client, db, 'ada@example.com');

    const response = await authed(client, 'PATCH', ME, cookie, {
      email: 'new@example.com',
      currentPassword: 'not-my-password',
    });

    expect(response.status).toBe(400);
    expect(await errorOf(response)).toMatchObject({
      code: 'VALIDATION_FAILED',
      details: [{ path: 'currentPassword', message: 'Incorrect password' }],
    });
    expect((await db.select().from(users))[0]?.email).toBe('ada@example.com');
  });

  it('changes the email, normalised, keeps the session, and moves login to the new address', async () => {
    const { cookie } = await signUp(client, db, 'ada@example.com');

    const response = await authed(client, 'PATCH', ME, cookie, {
      email: '  New@Example.COM ',
      currentPassword: PASSWORD,
    });

    expect(currentUserResponseSchema.parse(await response.json()).data.user.email).toBe(
      'new@example.com',
    );
    expect((await whoAmI(client, cookie)).status).toBe(200);
    expect((await signIn(client, 'new@example.com')).response.status).toBe(200);
    expect((await signIn(client, 'ada@example.com')).response.status).toBe(401);
  });

  it('refuses an address that another account already uses', async () => {
    await signUp(client, db, 'taken@example.com');
    const { cookie } = await signUp(client, db, 'ada@example.com');

    const response = await authed(client, 'PATCH', ME, cookie, {
      email: 'TAKEN@example.com',
      currentPassword: PASSWORD,
    });

    expect(response.status).toBe(409);
    expect((await errorOf(response)).code).toBe('EMAIL_ALREADY_REGISTERED');
    expect(await db.select().from(users).where(eq(users.email, 'ada@example.com'))).toHaveLength(1);
  });

  it('accepts re-submitting the address the account already has', async () => {
    const { cookie } = await signUp(client, db, 'ada@example.com');

    const response = await authed(client, 'PATCH', ME, cookie, {
      email: 'ada@example.com',
      currentPassword: PASSWORD,
    });

    expect(response.status).toBe(200);
  });
});

describe('POST /api/v1/users/me/password', () => {
  it('rejects a wrong current password and revokes nothing', async () => {
    const { cookie } = await signUp(client, db, 'ada@example.com');
    const other = await signIn(client, 'ada@example.com');
    const hashBefore = (await db.select().from(users))[0]?.passwordHash;

    const response = await authed(client, 'POST', ME_PASSWORD, cookie, {
      currentPassword: 'wrong-password-1',
      newPassword: NEW_PASSWORD,
    });

    expect(response.status).toBe(400);
    expect((await errorOf(response)).details?.[0]?.path).toBe('currentPassword');
    expect((await db.select().from(users))[0]?.passwordHash).toBe(hashBefore);
    expect((await whoAmI(client, other.cookie)).status).toBe(200);
  });

  it.each([
    ['a too-short new password', { currentPassword: PASSWORD, newPassword: 'short' }],
    ['reusing the current password', { currentPassword: PASSWORD, newPassword: PASSWORD }],
    ['a missing current password', { newPassword: NEW_PASSWORD }],
  ])('rejects %s', async (_label, body) => {
    const { cookie } = await signUp(client, db, 'ada@example.com');
    const hashBefore = (await db.select().from(users))[0]?.passwordHash;

    const response = await authed(client, 'POST', ME_PASSWORD, cookie, body);

    expect(response.status).toBe(400);
    expect((await db.select().from(users))[0]?.passwordHash).toBe(hashBefore);
  });

  it('switches to the new password, stored as a fresh Argon2id hash', async () => {
    const { cookie } = await signUp(client, db, 'ada@example.com');
    const hashBefore = (await db.select().from(users))[0]?.passwordHash;

    const response = await authed(client, 'POST', ME_PASSWORD, cookie, {
      currentPassword: PASSWORD,
      newPassword: NEW_PASSWORD,
    });

    expect(response.status).toBe(204);
    const [user] = await db.select().from(users);
    expect(user?.passwordHash).toMatch(/^\$argon2id\$/);
    expect(user?.passwordHash).not.toBe(hashBefore);
    expect(user?.passwordHash).not.toContain(NEW_PASSWORD);
    expect((await signIn(client, 'ada@example.com', PASSWORD)).response.status).toBe(401);
    expect((await signIn(client, 'ada@example.com', NEW_PASSWORD)).response.status).toBe(200);
  });

  it('signs out every other session but keeps the one that made the change', async () => {
    const current = await signUp(client, db, 'ada@example.com');
    const phone = await signIn(client, 'ada@example.com', PASSWORD, USER_AGENTS.iphoneSafari);
    const laptop = await signIn(client, 'ada@example.com', PASSWORD, USER_AGENTS.firefoxLinux);

    await authed(client, 'POST', ME_PASSWORD, current.cookie, {
      currentPassword: PASSWORD,
      newPassword: NEW_PASSWORD,
    });

    expect((await whoAmI(client, current.cookie)).status).toBe(200);
    expect((await whoAmI(client, phone.cookie)).status).toBe(401);
    expect((await whoAmI(client, laptop.cookie)).status).toBe(401);
    expect(await db.select().from(authSessions)).toHaveLength(1);
  });

  it("leaves other people's sessions alone", async () => {
    const ada = await signUp(client, db, 'ada@example.com');
    const grace = await signUp(client, db, 'grace@example.com');

    await authed(client, 'POST', ME_PASSWORD, ada.cookie, {
      currentPassword: PASSWORD,
      newPassword: NEW_PASSWORD,
    });

    expect((await whoAmI(client, grace.cookie)).status).toBe(200);
  });
});

describe('DELETE /api/v1/users/me', () => {
  it.each([
    ['no password', {}],
    ['a wrong password', { password: 'wrong-password-1' }],
  ])('refuses with %s and deletes nothing', async (_label, body) => {
    const { cookie, userId } = await signUp(client, db, 'ada@example.com');
    await insertUrl(db, { ownerUserId: userId });

    const response = await authed(client, 'DELETE', ME, cookie, body);

    expect(response.status).toBe(400);
    expect(await db.select().from(users)).toHaveLength(1);
    expect(await db.select().from(urls)).toHaveLength(1);
    expect((await whoAmI(client, cookie)).status).toBe(200);
  });

  it('deletes the account and everything it owns, down to click statistics', async () => {
    const { cookie, userId } = await signUp(client, db, 'ada@example.com');
    const link = await insertUrl(db, { ownerUserId: userId, shortCode: 'bye0001' });
    const click = buildClickEvent({
      urlId: link.id,
      userAgent: USER_AGENTS.chromeMac,
      referer: undefined,
      country: undefined,
      ownHosts: [],
    });
    if (!click) throw new Error('Expected a countable click');
    await recordClick(db, click);
    await signIn(client, 'ada@example.com'); // a second session

    const response = await authed(client, 'DELETE', ME, cookie, { password: PASSWORD });

    expect(response.status).toBe(204);
    expect(isCookieCleared(response, 'session')).toBe(true);
    expect(await db.select().from(users)).toHaveLength(0);
    expect(await db.select().from(authSessions)).toHaveLength(0);
    expect(await db.select().from(urls)).toHaveLength(0);
    expect(await db.select().from(clickEvents)).toHaveLength(0);
    expect(await db.select().from(dailyUrlStats)).toHaveLength(0);
    // The short link stops working, and the session cookie is dead.
    expect((await client.request('/bye0001')).status).toBe(404);
    expect((await whoAmI(client, cookie)).status).toBe(401);
  });

  it('keeps other accounts and their links intact', async () => {
    const ada = await signUp(client, db, 'ada@example.com');
    const grace = await signUp(client, db, 'grace@example.com');
    await insertUrl(db, { ownerUserId: grace.userId, shortCode: 'keep001' });

    await authed(client, 'DELETE', ME, ada.cookie, { password: PASSWORD });

    expect((await whoAmI(client, grace.cookie)).status).toBe(200);
    expect((await client.request('/keep001')).status).toBe(302);
  });

  it('retains the guest session the user had claimed, with the claimer unset', async () => {
    const guest = await createGuestLinks(client, 2);
    const registered = await client.request(
      '/api/v1/auth/register',
      jsonRequest(
        'POST',
        { email: 'ada@example.com', password: PASSWORD },
        { Cookie: guest.guestCookie },
      ),
    );
    const cookie = registered.headers
      .getSetCookie()
      .find((c) => c.startsWith('session='))
      ?.split(';')[0];

    await authed(client, 'DELETE', ME, cookie, { password: PASSWORD });

    const [session] = await db.select().from(anonymousSessions);
    expect(session?.claimedAt).not.toBeNull();
    expect(session?.claimedByUserId).toBeNull();
    expect(await db.select().from(urls)).toHaveLength(0);
  });

  it('lets the same email register again afterwards, starting fresh', async () => {
    const { cookie, userId } = await signUp(client, db, 'ada@example.com');
    await insertUrl(db, { ownerUserId: userId });
    await authed(client, 'DELETE', ME, cookie, { password: PASSWORD });

    expect((await signIn(client, 'ada@example.com')).response.status).toBe(401);
    const again = await signUp(client, db, 'ada@example.com');

    expect(again.userId).not.toBe(userId);
    expect(await db.select().from(urls)).toHaveLength(0);
  });
});

describe('protection shared by every account-settings endpoint', () => {
  const requests = [
    ['PATCH', ME, { displayName: 'Ada' }],
    ['POST', ME_PASSWORD, { currentPassword: PASSWORD, newPassword: NEW_PASSWORD }],
    ['DELETE', ME, { password: PASSWORD }],
  ] as const;

  it.each(requests)('%s %s requires a session', async (method, path, body) => {
    const response = await authed(client, method, path, undefined, body);

    expect(response.status).toBe(401);
    expect((await errorOf(response)).code).toBe('UNAUTHENTICATED');
  });

  it.each(requests)(
    '%s %s rejects a foreign origin before doing anything',
    async (method, path, body) => {
      const { cookie } = await signUp(client, db, 'ada@example.com');

      const response = await client.request(
        path,
        jsonRequest(method, body, { Cookie: cookie, Origin: 'https://evil.example' }),
      );

      expect(response.status).toBe(403);
      expect(await db.select().from(users)).toHaveLength(1);
    },
  );

  it.each(requests)(
    '%s %s uses the strict credential limiter, before any hashing',
    async (method, path, body) => {
      const { cookie } = await signUp(client, db, 'ada@example.com');
      const keys: string[] = [];
      const denying: RateLimit = {
        limit: ({ key }) => {
          keys.push(key);
          return Promise.resolve({ success: false });
        },
      };
      const limited = createTestClient(db, { AUTH_RATE_LIMITER: denying });
      vi.spyOn(console, 'error').mockImplementation(() => undefined);

      const response = await limited.request(
        path,
        jsonRequest(method, body, { Cookie: cookie, 'CF-Connecting-IP': '203.0.113.5' }),
      );

      expect(response.status).toBe(429);
      expect(keys).toEqual(['203.0.113.5']);
      expect(await db.select().from(users)).toHaveLength(1);
    },
  );
});
