import { eq } from 'drizzle-orm';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import {
  authSuccessResponseSchema,
  createUrlResponseSchema,
  listUrlsResponseSchema,
} from '@url-shortener/shared';
import { anonymousSessions, authSessions, urls, users } from '../src/db/schema';
import { registerUser } from '../src/modules/auth/auth.service';
import { claimGuestUrls } from '../src/modules/guest/guest-claim.service';
import { findGuestSession } from '../src/modules/guest/guest.service';
import {
  PASSWORD,
  cookieHeader,
  createGuestLinks,
  isCookieCleared,
  loginRequest,
  registerAndGetSession,
  registerRequest,
} from './helpers/auth-requests';
import {
  FAST_TEST_PASSWORD_HASHER,
  createTestClient,
  extractCookie,
  jsonRequest,
} from './helpers/test-app';
import { insertUser } from './helpers/factories';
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

async function claimedCount(response: Response): Promise<number> {
  return authSuccessResponseSchema.parse(await response.json()).data.claimedUrlCount;
}

describe('claiming guest links on registration', () => {
  it('moves every guest link to the new account and preserves short codes', async () => {
    const { guestCookie, shortCodes } = await createGuestLinks(client, 3);

    const response = await registerRequest(
      client,
      { email: 'ada@example.com', password: PASSWORD },
      guestCookie,
    );

    expect(response.status).toBe(201);
    expect(await claimedCount(response)).toBe(3);

    const [user] = await db.select().from(users);
    const rows = await db.select().from(urls);
    expect(rows).toHaveLength(3);
    expect(
      rows.every((row) => row.ownerUserId === user?.id && row.ownerAnonymousSessionId === null),
    ).toBe(true);
    expect(rows.map((row) => row.shortCode).sort()).toEqual([...shortCodes].sort());

    // Existing short links keep working after the transfer.
    for (const shortCode of shortCodes) {
      expect((await client.request(`/${shortCode}`)).status).toBe(302);
    }
  });

  it('retires the guest session and clears the guest cookie', async () => {
    const { guestCookie } = await createGuestLinks(client, 1);

    const response = await registerRequest(
      client,
      { email: 'ada@example.com', password: PASSWORD },
      guestCookie,
    );

    expect(isCookieCleared(response, 'guest_session')).toBe(true);
    const [session] = await db.select().from(anonymousSessions);
    expect(session?.claimedAt).not.toBeNull();
    expect(session?.claimedByUserId).toBe((await db.select().from(users))[0]?.id);

    // The old guest token is dead even if it is replayed.
    const replay = await client.request('/api/v1/guest/me', { headers: cookieHeader(guestCookie) });
    expect(replay.status).toBe(401);
  });

  it('lists the claimed links for the signed-in user', async () => {
    const { guestCookie, shortCodes } = await createGuestLinks(client, 2);
    const response = await registerRequest(
      client,
      { email: 'ada@example.com', password: PASSWORD },
      guestCookie,
    );
    const sessionCookie = extractCookie(response, 'session');

    const list = await client.request('/api/v1/urls', { headers: cookieHeader(sessionCookie) });

    const body = listUrlsResponseSchema.parse(await list.json());
    expect(body.data.map((url) => url.shortCode).sort()).toEqual([...shortCodes].sort());
  });

  it('registers normally and claims nothing when there is no guest cookie', async () => {
    const response = await registerRequest(client, {
      email: 'ada@example.com',
      password: PASSWORD,
    });

    expect(await claimedCount(response)).toBe(0);
    expect(isCookieCleared(response, 'guest_session')).toBe(false);
  });

  it('claims nothing for a forged guest cookie', async () => {
    const { guestCookie } = await createGuestLinks(client, 2);

    const response = await registerRequest(
      client,
      { email: 'ada@example.com', password: PASSWORD },
      'guest_session=forged-token',
    );

    expect(response.status).toBe(201);
    expect(await claimedCount(response)).toBe(0);
    const stillGuestOwned = await db.select().from(urls);
    expect(stillGuestOwned.every((row) => row.ownerUserId === null)).toBe(true);
    // The real guest is unaffected.
    expect(
      (await client.request('/api/v1/guest/me', { headers: cookieHeader(guestCookie) })).status,
    ).toBe(200);
  });

  it("cannot claim another visitor's links with one's own guest cookie", async () => {
    const victim = await createGuestLinks(client, 2);
    const attacker = await createGuestLinks(client, 1);

    const response = await registerRequest(
      client,
      { email: 'attacker@example.com', password: PASSWORD },
      attacker.guestCookie,
    );

    expect(await claimedCount(response)).toBe(1);
    const victimRows = (await db.select().from(urls)).filter((row) =>
      victim.shortCodes.includes(row.shortCode),
    );
    expect(victimRows).toHaveLength(2);
    expect(victimRows.every((row) => row.ownerUserId === null)).toBe(true);
  });

  it('does not claim links of an expired guest session', async () => {
    const { guestCookie } = await createGuestLinks(client, 2);
    await db.update(anonymousSessions).set({ createdAt: new Date(0), expiresAt: new Date(1000) });

    const response = await registerRequest(
      client,
      { email: 'ada@example.com', password: PASSWORD },
      guestCookie,
    );

    expect(response.status).toBe(201);
    expect(await claimedCount(response)).toBe(0);
    expect((await db.select().from(urls)).every((row) => row.ownerUserId === null)).toBe(true);
  });

  it('claims nothing and leaves the guest session intact when registration fails', async () => {
    await registerRequest(client, { email: 'taken@example.com', password: PASSWORD });
    const { guestCookie } = await createGuestLinks(client, 2);

    const response = await registerRequest(
      client,
      { email: 'taken@example.com', password: PASSWORD },
      guestCookie,
    );

    expect(response.status).toBe(409);
    expect(isCookieCleared(response, 'guest_session')).toBe(false);
    const guestRows = await db.select().from(urls);
    expect(
      guestRows.every((row) => row.ownerUserId === null && row.ownerAnonymousSessionId !== null),
    ).toBe(true);
    expect((await db.select().from(anonymousSessions))[0]?.claimedAt).toBeNull();
    expect(
      (await client.request('/api/v1/guest/me', { headers: cookieHeader(guestCookie) })).status,
    ).toBe(200);
  });
});

describe('claiming guest links on login', () => {
  beforeEach(async () => {
    await registerAndGetSession(client, 'ada@example.com');
  });

  it('claims links created before logging in to an existing account', async () => {
    const { guestCookie, shortCodes } = await createGuestLinks(client, 2);

    const response = await loginRequest(
      client,
      { email: 'ada@example.com', password: PASSWORD },
      guestCookie,
    );

    expect(response.status).toBe(200);
    expect(await claimedCount(response)).toBe(2);
    const owned = await db
      .select()
      .from(urls)
      .where(eq(urls.ownerUserId, (await db.select().from(users))[0]?.id ?? ''));
    expect(owned.map((row) => row.shortCode).sort()).toEqual([...shortCodes].sort());
    expect(isCookieCleared(response, 'guest_session')).toBe(true);
  });

  it('does not claim anything when the password is wrong', async () => {
    const { guestCookie } = await createGuestLinks(client, 2);

    const response = await loginRequest(
      client,
      { email: 'ada@example.com', password: 'wrong-password-1' },
      guestCookie,
    );

    expect(response.status).toBe(401);
    expect((await db.select().from(urls)).every((row) => row.ownerUserId === null)).toBe(true);
    expect((await db.select().from(anonymousSessions))[0]?.claimedAt).toBeNull();
    expect(
      (await client.request('/api/v1/guest/me', { headers: cookieHeader(guestCookie) })).status,
    ).toBe(200);
  });

  it('treats a repeated claim with a stale guest cookie as a harmless no-op', async () => {
    const { guestCookie } = await createGuestLinks(client, 2);
    const first = await loginRequest(
      client,
      { email: 'ada@example.com', password: PASSWORD },
      guestCookie,
    );
    expect(await claimedCount(first)).toBe(2);

    const second = await loginRequest(
      client,
      { email: 'ada@example.com', password: PASSWORD },
      guestCookie,
    );

    expect(second.status).toBe(200);
    expect(await claimedCount(second)).toBe(0);
    expect(await db.select().from(urls)).toHaveLength(2);
  });

  it('transfers exactly once when two logins race with the same guest cookie', async () => {
    const { guestCookie } = await createGuestLinks(client, 4);
    const credentials = { email: 'ada@example.com', password: PASSWORD };

    const responses = await Promise.all([
      loginRequest(client, credentials, guestCookie),
      loginRequest(client, credentials, guestCookie),
    ]);

    const counts = await Promise.all(responses.map(claimedCount));
    expect(counts.sort()).toEqual([0, 4]);
    expect(await db.select().from(urls)).toHaveLength(4);
  });

  it('keeps a different user from inheriting links that were already claimed', async () => {
    const { guestCookie } = await createGuestLinks(client, 2);
    await loginRequest(client, { email: 'ada@example.com', password: PASSWORD }, guestCookie);

    const second = await registerRequest(
      client,
      { email: 'grace@example.com', password: PASSWORD },
      guestCookie,
    );

    expect(await claimedCount(second)).toBe(0);
    const [ada] = await db.select().from(users).where(eq(users.email, 'ada@example.com'));
    expect((await db.select().from(urls)).every((row) => row.ownerUserId === ada?.id)).toBe(true);
  });
});

describe('URL ownership for signed-in users', () => {
  it('creates links owned by the user without starting a guest session', async () => {
    const { cookie } = await registerAndGetSession(client, 'ada@example.com');

    const response = await client.request(
      '/api/v1/urls',
      jsonRequest('POST', { originalUrl: 'https://example.com/mine' }, cookieHeader(cookie)),
    );

    expect(response.status).toBe(201);
    createUrlResponseSchema.parse(await response.json());
    expect(extractCookie(response, 'guest_session')).toBeUndefined();
    const [row] = await db.select().from(urls);
    expect(row?.ownerUserId).not.toBeNull();
    expect(row?.ownerAnonymousSessionId).toBeNull();
    expect(await db.select().from(anonymousSessions)).toHaveLength(0);
  });

  it("never shows one user's links to another", async () => {
    const ada = await registerAndGetSession(client, 'ada@example.com');
    const grace = await registerAndGetSession(client, 'grace@example.com');
    await client.request(
      '/api/v1/urls',
      jsonRequest(
        'POST',
        { originalUrl: 'https://example.com/ada-only' },
        cookieHeader(ada.cookie),
      ),
    );

    const list = await client.request('/api/v1/urls', { headers: cookieHeader(grace.cookie) });

    expect(listUrlsResponseSchema.parse(await list.json()).data).toHaveLength(0);
  });

  it('prefers the signed-in user over a guest cookie sent alongside', async () => {
    const { guestCookie } = await createGuestLinks(client, 1);
    const { cookie } = await registerAndGetSession(client, 'ada@example.com');

    await client.request(
      '/api/v1/urls',
      jsonRequest(
        'POST',
        { originalUrl: 'https://example.com/both' },
        cookieHeader(cookie, guestCookie),
      ),
    );

    const [ada] = await db.select().from(users);
    const owned = await db
      .select()
      .from(urls)
      .where(eq(urls.ownerUserId, ada?.id ?? ''));
    expect(owned.map((row) => row.originalUrl)).toEqual(['https://example.com/both']);
  });

  it('still answers 401 for visitors with neither a user nor a guest session', async () => {
    const response = await client.request('/api/v1/urls');

    expect(response.status).toBe(401);
  });
});

describe('claim atomicity', () => {
  it('rolls back the account, the claim and the session when a later step fails', async () => {
    const { guestCookie } = await createGuestLinks(client, 2);
    const guestToken = guestCookie.split('=')[1] ?? '';
    const guestSession = await findGuestSession(db, guestToken);
    expect(guestSession).toBeDefined();

    // With `now` at the epoch the claim succeeds, but the auth session it then tries to create
    // would expire before it was created, which the database rejects *after* the claim ran.
    const failure = await registerUser(
      db,
      FAST_TEST_PASSWORD_HASHER,
      { email: 'ada@example.com', password: PASSWORD },
      guestSession,
      'Test device',
      new Date(0),
    ).catch((error: unknown) => error);

    expect(failure).toBeInstanceOf(Error);
    expect(await db.select().from(users)).toHaveLength(0);
    expect(await db.select().from(authSessions)).toHaveLength(0);
    const rows = await db.select().from(urls);
    expect(rows).toHaveLength(2);
    expect(
      rows.every((row) => row.ownerUserId === null && row.ownerAnonymousSessionId !== null),
    ).toBe(true);
    expect((await db.select().from(anonymousSessions))[0]?.claimedAt).toBeNull();
  });

  it('keeps the first claimer when a second, stale claim arrives for the same session', async () => {
    const { guestCookie } = await createGuestLinks(client, 3);
    const guestSession = await findGuestSession(db, guestCookie.split('=')[1] ?? '');
    const firstUser = await insertUser(db);
    const secondUser = await insertUser(db);
    const claim = { anonymousSessionId: guestSession?.id ?? '', now: new Date() };

    // Both requests looked the session up while it was still unclaimed (a stale view),
    // then their transactions run one after the other.
    const first = await db.transaction((tx) =>
      claimGuestUrls(tx, { ...claim, userId: firstUser.id }),
    );
    const second = await db.transaction((tx) =>
      claimGuestUrls(tx, { ...claim, userId: secondUser.id }),
    );

    expect([first, second]).toEqual([3, 0]);
    const [session] = await db.select().from(anonymousSessions);
    expect(session?.claimedByUserId).toBe(firstUser.id);
    const rows = await db.select().from(urls);
    expect(rows.every((row) => row.ownerUserId === firstUser.id)).toBe(true);
  });
});
