import { eq } from 'drizzle-orm';
import { afterAll, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  apiErrorSchema,
  authSuccessResponseSchema,
  currentUserResponseSchema,
} from '@url-shortener/shared';
import { authSessions, users } from '../src/db/schema';
import { createPasswordHasher } from '../src/lib/password-hasher';
import { hashSessionToken } from '../src/lib/session-token';
import {
  PASSWORD,
  cookieHeader,
  isCookieCleared,
  loginRequest,
  registerAndGetSession,
  registerRequest,
} from './helpers/auth-requests';
import { createTestClient, extractCookie, jsonRequest } from './helpers/test-app';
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

describe('POST /api/v1/auth/register', () => {
  it('creates the account and signs the user in with a hardened cookie', async () => {
    const response = await registerRequest(client, {
      email: '  Ada@Example.COM ',
      password: PASSWORD,
      displayName: 'Ada',
    });

    expect(response.status).toBe(201);
    const { data } = authSuccessResponseSchema.parse(await response.json());
    expect(data.user).toMatchObject({ email: 'ada@example.com', displayName: 'Ada' });
    expect(data.claimedUrlCount).toBe(0);
    expect(response.headers.get('Cache-Control')).toBe('no-store');

    const setCookie = response.headers.getSetCookie().join(';');
    expect(setCookie).toContain('session=');
    expect(setCookie).toContain('HttpOnly');
    expect(setCookie).toContain('SameSite=Lax');
    expect(setCookie).not.toContain('Secure');
  });

  it('marks the cookie Secure in production', async () => {
    const productionClient = createTestClient(db, { APP_ENV: 'production' });
    const response = await registerRequest(productionClient, {
      email: 'a@example.com',
      password: PASSWORD,
    });

    expect(response.headers.getSetCookie().join(';')).toContain('Secure');
  });

  it('never returns or stores the password in a recoverable form', async () => {
    const response = await registerRequest(client, {
      email: 'ada@example.com',
      password: PASSWORD,
    });
    const text = await response.text();

    expect(text).not.toContain(PASSWORD);
    expect(text.toLowerCase()).not.toContain('hash');

    const [user] = await db.select().from(users);
    expect(user?.passwordHash).toMatch(/^\$argon2id\$/);
    expect(user?.passwordHash).not.toContain(PASSWORD);
  });

  it('stores only the hash of the session token', async () => {
    const response = await registerRequest(client, {
      email: 'ada@example.com',
      password: PASSWORD,
    });
    const token = extractCookie(response, 'session')?.split('=')[1] ?? '';

    const [session] = await db.select().from(authSessions);
    expect(session?.tokenHash).toBe(await hashSessionToken(token));
    expect(session?.tokenHash).not.toBe(token);
  });

  it('rejects a duplicate email regardless of letter case', async () => {
    await registerRequest(client, { email: 'ada@example.com', password: PASSWORD });

    const response = await registerRequest(client, {
      email: 'ADA@example.com',
      password: PASSWORD,
    });

    expect(response.status).toBe(409);
    expect(apiErrorSchema.parse(await response.json()).error.code).toBe('EMAIL_ALREADY_REGISTERED');
    expect(await db.select().from(users)).toHaveLength(1);
    expect(extractCookie(response, 'session')).toBeUndefined();
  });

  it('survives two simultaneous signups with the same email', async () => {
    const [first, second] = await Promise.all([
      registerRequest(client, { email: 'race@example.com', password: PASSWORD }),
      registerRequest(client, { email: 'race@example.com', password: PASSWORD }),
    ]);

    expect([first.status, second.status].sort()).toEqual([201, 409]);
    expect(await db.select().from(users)).toHaveLength(1);
  });

  it.each([
    ['a short password', { email: 'a@example.com', password: 'short' }],
    ['an invalid email', { email: 'not-an-email', password: PASSWORD }],
    ['a missing email', { password: PASSWORD }],
    ['an over-long password', { email: 'a@example.com', password: 'a'.repeat(129) }],
  ])('rejects %s and creates nothing', async (_label, body) => {
    const response = await registerRequest(client, body);

    expect(response.status).toBe(400);
    expect(apiErrorSchema.parse(await response.json()).error.code).toBe('VALIDATION_FAILED');
    expect(await db.select().from(users)).toHaveLength(0);
    expect(await db.select().from(authSessions)).toHaveLength(0);
  });
});

describe('POST /api/v1/auth/login', () => {
  beforeEach(async () => {
    await registerRequest(client, { email: 'ada@example.com', password: PASSWORD });
    await db.delete(authSessions);
  });

  it('signs in with the right credentials, ignoring email case and padding', async () => {
    const response = await loginRequest(client, { email: ' ADA@example.com ', password: PASSWORD });

    expect(response.status).toBe(200);
    authSuccessResponseSchema.parse(await response.json());
    expect(extractCookie(response, 'session')).toBeDefined();
    expect(await db.select().from(authSessions)).toHaveLength(1);
  });

  it('gives identical responses for a wrong password and an unknown account', async () => {
    const wrongPassword = await loginRequest(client, {
      email: 'ada@example.com',
      password: 'wrong-password-1',
    });
    const unknownAccount = await loginRequest(client, {
      email: 'nobody@example.com',
      password: 'wrong-password-1',
    });

    expect(wrongPassword.status).toBe(401);
    expect(unknownAccount.status).toBe(401);
    const wrongBody = apiErrorSchema.parse(await wrongPassword.json());
    expect(wrongBody).toEqual(apiErrorSchema.parse(await unknownAccount.json()));
    expect(wrongBody.error.code).toBe('INVALID_CREDENTIALS');
    expect(extractCookie(wrongPassword, 'session')).toBeUndefined();
    expect(await db.select().from(authSessions)).toHaveLength(0);
  });

  it('spends hashing effort even when the account does not exist', async () => {
    const real = createPasswordHasher({ memoryKiB: 8, iterations: 1, parallelism: 1 });
    const verifyAgainstDummy = vi.fn(real.verifyAgainstDummy);
    const spyClient = createTestClient(db, {}, { ...real, verifyAgainstDummy });

    await loginRequest(spyClient, { email: 'nobody@example.com', password: 'whatever-password' });

    expect(verifyAgainstDummy).toHaveBeenCalledOnce();
  });

  it('rejects malformed login bodies', async () => {
    const response = await loginRequest(client, { email: 'ada@example.com' });

    expect(response.status).toBe(400);
  });
});

describe('GET /api/v1/auth/me', () => {
  it('returns the signed-in user', async () => {
    const { cookie } = await registerAndGetSession(client, 'ada@example.com');

    const response = await client.request('/api/v1/auth/me', { headers: cookieHeader(cookie) });

    expect(response.status).toBe(200);
    expect(currentUserResponseSchema.parse(await response.json()).data.user.email).toBe(
      'ada@example.com',
    );
    expect(response.headers.get('Cache-Control')).toBe('no-store');
  });

  it.each([
    ['no cookie', undefined],
    ['a forged token', 'session=forged-token'],
  ])('rejects %s with 401', async (_label, cookie) => {
    const response = await client.request('/api/v1/auth/me', { headers: cookieHeader(cookie) });

    expect(response.status).toBe(401);
    expect(apiErrorSchema.parse(await response.json()).error.code).toBe('UNAUTHENTICATED');
  });

  it('rejects an expired session', async () => {
    const { cookie } = await registerAndGetSession(client, 'ada@example.com');
    await db.update(authSessions).set({ createdAt: new Date(0), expiresAt: new Date(1000) });

    const response = await client.request('/api/v1/auth/me', { headers: cookieHeader(cookie) });

    expect(response.status).toBe(401);
  });

  it('stops working when the user is deleted', async () => {
    const { cookie } = await registerAndGetSession(client, 'ada@example.com');
    await db.delete(users);

    const response = await client.request('/api/v1/auth/me', { headers: cookieHeader(cookie) });

    expect(response.status).toBe(401);
  });
});

describe('POST /api/v1/auth/logout', () => {
  it('ends the session server-side and clears the cookie', async () => {
    const { cookie } = await registerAndGetSession(client, 'ada@example.com');

    const response = await client.request(
      '/api/v1/auth/logout',
      jsonRequest('POST', {}, cookieHeader(cookie)),
    );

    expect(response.status).toBe(204);
    expect(isCookieCleared(response, 'session')).toBe(true);
    expect(await db.select().from(authSessions)).toHaveLength(0);

    // The old token is dead even if someone kept a copy of it.
    const replay = await client.request('/api/v1/auth/me', { headers: cookieHeader(cookie) });
    expect(replay.status).toBe(401);
  });

  it('only ends the session it was called with', async () => {
    const first = await registerAndGetSession(client, 'ada@example.com');
    const secondLogin = await loginRequest(client, {
      email: 'ada@example.com',
      password: PASSWORD,
    });
    const secondCookie = extractCookie(secondLogin, 'session');

    await client.request(
      '/api/v1/auth/logout',
      jsonRequest('POST', {}, cookieHeader(first.cookie)),
    );

    const stillValid = await client.request('/api/v1/auth/me', {
      headers: cookieHeader(secondCookie),
    });
    expect(stillValid.status).toBe(200);
    expect(
      await db
        .select()
        .from(authSessions)
        .where(eq(authSessions.userId, (await db.select().from(users))[0]?.id ?? '')),
    ).toHaveLength(1);
  });

  it('is idempotent without a session', async () => {
    const response = await client.request('/api/v1/auth/logout', jsonRequest('POST', {}));

    expect(response.status).toBe(204);
  });
});

describe('credential endpoint protection', () => {
  it('rejects cross-origin registration attempts', async () => {
    const response = await client.request(
      '/api/v1/auth/register',
      jsonRequest(
        'POST',
        { email: 'a@example.com', password: PASSWORD },
        { Origin: 'https://evil.example' },
      ),
    );

    expect(response.status).toBe(403);
    expect(await db.select().from(users)).toHaveLength(0);
  });

  it('uses the dedicated auth limiter and does no hashing when it trips', async () => {
    const keys: string[] = [];
    const denying: RateLimit = {
      limit: ({ key }) => {
        keys.push(key);
        return Promise.resolve({ success: false });
      },
    };
    const real = createPasswordHasher({ memoryKiB: 8, iterations: 1, parallelism: 1 });
    const hash = vi.fn(real.hash);
    const limitedClient = createTestClient(db, { AUTH_RATE_LIMITER: denying }, { ...real, hash });

    const response = await limitedClient.request(
      '/api/v1/auth/register',
      jsonRequest(
        'POST',
        { email: 'a@example.com', password: PASSWORD },
        { 'CF-Connecting-IP': '203.0.113.9' },
      ),
    );

    expect(response.status).toBe(429);
    expect(keys).toEqual(['203.0.113.9']);
    expect(hash).not.toHaveBeenCalled();
    expect(await db.select().from(users)).toHaveLength(0);
  });
});
