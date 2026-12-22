import { eq } from 'drizzle-orm';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { MAX_URL_LENGTH } from '@url-shortener/shared';
import {
  anonymousSessions,
  authSessions,
  clickEvents,
  dailyUrlStats,
  urls,
  users,
} from '../../src/db/schema';
import { POSTGRES_ERROR_CODES, expectDatabaseError } from '../helpers/database-errors';
import { insertAnonymousSession, insertUrl, insertUser } from '../helpers/factories';
import { createTestDatabase } from '../helpers/test-database';

const testDatabase = await createTestDatabase();
const { db } = testDatabase;

const A_NONEXISTENT_UUID = '00000000-0000-4000-8000-000000000000';
const STAT_DATE = '2026-12-01';

function minutesFromNow(minutes: number): Date {
  return new Date(Date.now() + minutes * 60_000);
}

beforeEach(async () => {
  await testDatabase.resetData();
});

afterAll(async () => {
  await testDatabase.close();
});

describe('users', () => {
  it('rejects a duplicate email', async () => {
    await insertUser(db, 'a@example.com');
    await expectDatabaseError(insertUser(db, 'a@example.com'), {
      code: POSTGRES_ERROR_CODES.UNIQUE_VIOLATION,
      constraint: 'users_email_unique',
    });
  });

  it('rejects a non-lowercase email', async () => {
    await expectDatabaseError(insertUser(db, 'Mixed@Example.com'), {
      code: POSTGRES_ERROR_CODES.CHECK_VIOLATION,
      constraint: 'users_email_lowercase_check',
    });
  });
});

describe('urls ownership invariant', () => {
  it('accepts a URL owned by a user', async () => {
    const user = await insertUser(db);
    const url = await insertUrl(db, { ownerUserId: user.id });
    expect(url.ownerAnonymousSessionId).toBeNull();
  });

  it('accepts a URL owned by an anonymous session', async () => {
    const session = await insertAnonymousSession(db);
    const url = await insertUrl(db, { ownerAnonymousSessionId: session.id });
    expect(url.ownerUserId).toBeNull();
  });

  it('rejects a URL with no owner', async () => {
    await expectDatabaseError(insertUrl(db, {}), {
      code: POSTGRES_ERROR_CODES.CHECK_VIOLATION,
      constraint: 'urls_single_owner_check',
    });
  });

  it('rejects a URL with two owners', async () => {
    const user = await insertUser(db);
    const session = await insertAnonymousSession(db);
    await expectDatabaseError(
      insertUrl(db, { ownerUserId: user.id, ownerAnonymousSessionId: session.id }),
      { code: POSTGRES_ERROR_CODES.CHECK_VIOLATION, constraint: 'urls_single_owner_check' },
    );
  });

  it('rejects an owner that does not exist', async () => {
    await expectDatabaseError(insertUrl(db, { ownerUserId: A_NONEXISTENT_UUID }), {
      code: POSTGRES_ERROR_CODES.FOREIGN_KEY_VIOLATION,
    });
  });
});

describe('urls column constraints', () => {
  it('rejects a duplicate short code', async () => {
    const user = await insertUser(db);
    await insertUrl(db, { ownerUserId: user.id, shortCode: 'abc123' });
    await expectDatabaseError(insertUrl(db, { ownerUserId: user.id, shortCode: 'abc123' }), {
      code: POSTGRES_ERROR_CODES.UNIQUE_VIOLATION,
      constraint: 'urls_short_code_unique',
    });
  });

  it.each(['ab', 'has space', 'slash/code', 'a'.repeat(33)])(
    'rejects the malformed short code %j',
    async (shortCode) => {
      const user = await insertUser(db);
      await expectDatabaseError(insertUrl(db, { ownerUserId: user.id, shortCode }), {
        code: POSTGRES_ERROR_CODES.CHECK_VIOLATION,
        constraint: 'urls_short_code_format_check',
      });
    },
  );

  it.each(['javascript:alert(1)', 'ftp://example.com/file', 'example.com'])(
    'rejects the non-http destination %j',
    async (originalUrl) => {
      const user = await insertUser(db);
      await expectDatabaseError(insertUrl(db, { ownerUserId: user.id, originalUrl }), {
        code: POSTGRES_ERROR_CODES.CHECK_VIOLATION,
        constraint: 'urls_original_url_scheme_check',
      });
    },
  );

  it('rejects a destination longer than the maximum URL length', async () => {
    const user = await insertUser(db);
    const originalUrl = `https://example.com/${'a'.repeat(MAX_URL_LENGTH)}`;
    await expectDatabaseError(insertUrl(db, { ownerUserId: user.id, originalUrl }), {
      code: POSTGRES_ERROR_CODES.CHECK_VIOLATION,
      constraint: 'urls_original_url_length_check',
    });
  });

  it('defaults new URLs to active with no expiry', async () => {
    const user = await insertUser(db);
    const url = await insertUrl(db, { ownerUserId: user.id });
    expect(url.isActive).toBe(true);
    expect(url.expiresAt).toBeNull();
  });
});

describe('guest-to-account claiming (database level)', () => {
  it('transfers URLs atomically and preserves short codes', async () => {
    const session = await insertAnonymousSession(db);
    const first = await insertUrl(db, { ownerAnonymousSessionId: session.id, shortCode: 'first1' });
    const second = await insertUrl(db, {
      ownerAnonymousSessionId: session.id,
      shortCode: 'second',
    });
    const user = await insertUser(db);

    await db.transaction(async (tx) => {
      await tx
        .update(urls)
        .set({ ownerUserId: user.id, ownerAnonymousSessionId: null })
        .where(eq(urls.ownerAnonymousSessionId, session.id));
      await tx
        .update(anonymousSessions)
        .set({ claimedAt: new Date(), claimedByUserId: user.id })
        .where(eq(anonymousSessions.id, session.id));
    });

    const owned = await db.select().from(urls).where(eq(urls.ownerUserId, user.id));
    expect(owned.map((url) => url.shortCode).sort()).toEqual(
      [first.shortCode, second.shortCode].sort(),
    );
    expect(owned.every((url) => url.ownerAnonymousSessionId === null)).toBe(true);

    const [claimedSession] = await db
      .select()
      .from(anonymousSessions)
      .where(eq(anonymousSessions.id, session.id));
    expect(claimedSession?.claimedByUserId).toBe(user.id);
  });

  it('rolls everything back when one step of the transfer fails', async () => {
    const session = await insertAnonymousSession(db);
    const url = await insertUrl(db, { ownerAnonymousSessionId: session.id });
    const user = await insertUser(db);

    await expectDatabaseError(
      db.transaction(async (tx) => {
        await tx
          .update(urls)
          .set({ ownerUserId: user.id, ownerAnonymousSessionId: null })
          .where(eq(urls.id, url.id));
        // Violates the claim consistency check (claimer without claimed_at).
        await tx
          .update(anonymousSessions)
          .set({ claimedByUserId: user.id })
          .where(eq(anonymousSessions.id, session.id));
      }),
      {
        code: POSTGRES_ERROR_CODES.CHECK_VIOLATION,
        constraint: 'anonymous_sessions_claim_consistency_check',
      },
    );

    const [unchanged] = await db.select().from(urls).where(eq(urls.id, url.id));
    expect(unchanged?.ownerUserId).toBeNull();
    expect(unchanged?.ownerAnonymousSessionId).toBe(session.id);
  });

  it('keeps transferred URLs when the claimed anonymous session is deleted', async () => {
    const session = await insertAnonymousSession(db);
    const url = await insertUrl(db, { ownerAnonymousSessionId: session.id });
    const user = await insertUser(db);
    await db
      .update(urls)
      .set({ ownerUserId: user.id, ownerAnonymousSessionId: null })
      .where(eq(urls.id, url.id));

    await db.delete(anonymousSessions).where(eq(anonymousSessions.id, session.id));

    expect(await db.select().from(urls).where(eq(urls.id, url.id))).toHaveLength(1);
  });
});

describe('sessions', () => {
  it('rejects a claimer without a claimed_at timestamp', async () => {
    const user = await insertUser(db);
    await expectDatabaseError(
      db.insert(anonymousSessions).values({
        tokenHash: 'x',
        expiresAt: minutesFromNow(1),
        claimedByUserId: user.id,
      }),
      {
        code: POSTGRES_ERROR_CODES.CHECK_VIOLATION,
        constraint: 'anonymous_sessions_claim_consistency_check',
      },
    );
  });

  it('rejects a duplicate auth session token hash', async () => {
    const user = await insertUser(db);
    const values = { userId: user.id, tokenHash: 'same', expiresAt: minutesFromNow(60) };
    await db.insert(authSessions).values(values);
    await expectDatabaseError(db.insert(authSessions).values(values), {
      code: POSTGRES_ERROR_CODES.UNIQUE_VIOLATION,
      constraint: 'auth_sessions_token_hash_unique',
    });
  });

  it('rejects a session that expires before it was created', async () => {
    const user = await insertUser(db);
    await expectDatabaseError(
      db.insert(authSessions).values({ userId: user.id, tokenHash: 'y', expiresAt: new Date(0) }),
      {
        code: POSTGRES_ERROR_CODES.CHECK_VIOLATION,
        constraint: 'auth_sessions_expiry_after_creation_check',
      },
    );
  });

  it('deletes auth sessions when their user is deleted', async () => {
    const user = await insertUser(db);
    await db
      .insert(authSessions)
      .values({ userId: user.id, tokenHash: 'z', expiresAt: minutesFromNow(60) });

    await db.delete(users).where(eq(users.id, user.id));

    expect(await db.select().from(authSessions)).toHaveLength(0);
  });
});

describe('analytics tables', () => {
  it('rejects an invalid country code', async () => {
    const user = await insertUser(db);
    const url = await insertUrl(db, { ownerUserId: user.id });
    await expectDatabaseError(db.insert(clickEvents).values({ urlId: url.id, countryCode: 'us' }), {
      code: POSTGRES_ERROR_CODES.CHECK_VIOLATION,
      constraint: 'click_events_country_code_check',
    });
  });

  it('rejects an unknown device category', async () => {
    const user = await insertUser(db);
    const url = await insertUrl(db, { ownerUserId: user.id });
    await expectDatabaseError(
      db.insert(clickEvents).values({
        urlId: url.id,
        // Deliberately bypasses the TypeScript enum to prove the database enforces it.
        deviceCategory: 'toaster' as unknown as 'unknown',
      }),
      { code: POSTGRES_ERROR_CODES.INVALID_TEXT_REPRESENTATION },
    );
  });

  it('defaults the device category to unknown', async () => {
    const user = await insertUser(db);
    const url = await insertUrl(db, { ownerUserId: user.id });
    const [event] = await db.insert(clickEvents).values({ urlId: url.id }).returning();
    expect(event?.deviceCategory).toBe('unknown');
  });

  it('allows only one daily stats row per URL and day', async () => {
    const user = await insertUser(db);
    const url = await insertUrl(db, { ownerUserId: user.id });
    await db.insert(dailyUrlStats).values({ urlId: url.id, statDate: STAT_DATE, clickCount: 1 });
    await expectDatabaseError(
      db.insert(dailyUrlStats).values({ urlId: url.id, statDate: STAT_DATE, clickCount: 2 }),
      {
        code: POSTGRES_ERROR_CODES.UNIQUE_VIOLATION,
        constraint: 'daily_url_stats_url_id_stat_date_unique',
      },
    );
  });

  it('rejects a negative click count', async () => {
    const user = await insertUser(db);
    const url = await insertUrl(db, { ownerUserId: user.id });
    await expectDatabaseError(
      db.insert(dailyUrlStats).values({ urlId: url.id, statDate: STAT_DATE, clickCount: -1 }),
      {
        code: POSTGRES_ERROR_CODES.CHECK_VIOLATION,
        constraint: 'daily_url_stats_click_count_check',
      },
    );
  });

  it('cascades deletes from a user through URLs to click events and stats', async () => {
    const user = await insertUser(db);
    const url = await insertUrl(db, { ownerUserId: user.id });
    await db.insert(clickEvents).values({ urlId: url.id });
    await db.insert(dailyUrlStats).values({ urlId: url.id, statDate: STAT_DATE, clickCount: 1 });

    await db.delete(users).where(eq(users.id, user.id));

    expect(await db.select().from(urls)).toHaveLength(0);
    expect(await db.select().from(clickEvents)).toHaveLength(0);
    expect(await db.select().from(dailyUrlStats)).toHaveLength(0);
  });
});
