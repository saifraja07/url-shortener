import { eq } from 'drizzle-orm';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { apiErrorSchema, guestSessionResponseSchema } from '@url-shortener/shared';
import { anonymousSessions } from '../src/db/schema';
import { hashSessionToken } from '../src/lib/session-token';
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

async function startSession() {
  const response = await client.request('/api/v1/guest/session', jsonRequest('POST', {}));
  const cookie = extractCookie(response, 'guest_session');
  if (!cookie) throw new Error('Expected a guest_session cookie');
  return { response, cookie, token: cookie.split('=')[1] ?? '' };
}

describe('POST /api/v1/guest/session', () => {
  it('creates a session and sets a hardened HttpOnly cookie', async () => {
    const { response } = await startSession();

    expect(response.status).toBe(200);
    guestSessionResponseSchema.parse(await response.json());
    const setCookie = response.headers.getSetCookie().join(';');
    expect(setCookie).toContain('HttpOnly');
    expect(setCookie).toContain('SameSite=Lax');
    expect(setCookie).toContain('Path=/');
    expect(setCookie).not.toContain('Secure');
  });

  it('marks the cookie Secure in production', async () => {
    const productionClient = createTestClient(db, { APP_ENV: 'production' });
    const response = await productionClient.request(
      '/api/v1/guest/session',
      jsonRequest('POST', {}),
    );

    expect(response.headers.getSetCookie().join(';')).toContain('Secure');
  });

  it('stores only the SHA-256 hash of the token, never the token itself', async () => {
    const { token } = await startSession();

    const rows = await db.select().from(anonymousSessions);
    expect(rows).toHaveLength(1);
    expect(rows[0]?.tokenHash).toBe(await hashSessionToken(token));
    expect(rows[0]?.tokenHash).not.toBe(token);
    expect(token.length).toBeGreaterThanOrEqual(43);
  });

  it('reuses the existing session when the cookie is valid', async () => {
    const { cookie } = await startSession();

    const second = await client.request(
      '/api/v1/guest/session',
      jsonRequest('POST', {}, { Cookie: cookie }),
    );

    expect(extractCookie(second, 'guest_session')).toBeUndefined();
    expect(await db.select().from(anonymousSessions)).toHaveLength(1);
  });

  it('issues a fresh session when the cookie token is unknown', async () => {
    const response = await client.request(
      '/api/v1/guest/session',
      jsonRequest('POST', {}, { Cookie: 'guest_session=forged-token' }),
    );

    expect(extractCookie(response, 'guest_session')).toBeDefined();
    expect(extractCookie(response, 'guest_session')).not.toContain('forged-token');
  });
});

describe('GET /api/v1/guest/me', () => {
  it('returns the session for a valid cookie', async () => {
    const { cookie } = await startSession();
    const response = await client.request('/api/v1/guest/me', { headers: { Cookie: cookie } });

    expect(response.status).toBe(200);
  });

  it.each([
    ['no cookie', undefined],
    ['a forged cookie', 'guest_session=forged-token'],
  ])('rejects %s with 401', async (_label, cookie) => {
    const response = await client.request(
      '/api/v1/guest/me',
      cookie ? { headers: { Cookie: cookie } } : {},
    );

    expect(response.status).toBe(401);
    expect(apiErrorSchema.parse(await response.json()).error.code).toBe('GUEST_SESSION_REQUIRED');
  });

  it('rejects an expired session', async () => {
    const { cookie } = await startSession();
    await db.update(anonymousSessions).set({ createdAt: new Date(0), expiresAt: new Date(1000) });

    const response = await client.request('/api/v1/guest/me', { headers: { Cookie: cookie } });
    expect(response.status).toBe(401);
  });

  it('rejects a claimed session', async () => {
    const { cookie, token } = await startSession();
    await db
      .update(anonymousSessions)
      .set({ claimedAt: new Date() })
      .where(eq(anonymousSessions.tokenHash, await hashSessionToken(token)));

    const response = await client.request('/api/v1/guest/me', { headers: { Cookie: cookie } });
    expect(response.status).toBe(401);
  });
});

describe('origin protection', () => {
  it('rejects unsafe requests from a foreign origin', async () => {
    const response = await client.request(
      '/api/v1/guest/session',
      jsonRequest('POST', {}, { Origin: 'https://evil.example' }),
    );

    expect(response.status).toBe(403);
    expect(apiErrorSchema.parse(await response.json()).error.code).toBe('ORIGIN_NOT_ALLOWED');
    expect(await db.select().from(anonymousSessions)).toHaveLength(0);
  });

  it('allows unsafe requests from the configured web origin and exposes CORS credentials', async () => {
    const response = await client.request(
      '/api/v1/guest/session',
      jsonRequest('POST', {}, { Origin: 'http://localhost:5173' }),
    );

    expect(response.status).toBe(200);
    expect(response.headers.get('Access-Control-Allow-Origin')).toBe('http://localhost:5173');
    expect(response.headers.get('Access-Control-Allow-Credentials')).toBe('true');
  });
});
