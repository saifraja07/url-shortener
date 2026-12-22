import { and, eq, gt, isNull } from 'drizzle-orm';
import type { Database } from '../../db/client';
import { anonymousSessions } from '../../db/schema';

export async function insertAnonymousSession(
  db: Database,
  values: { tokenHash: string; expiresAt: Date },
) {
  const [session] = await db.insert(anonymousSessions).values(values).returning();
  if (!session) throw new Error('Failed to insert anonymous session');
  return session;
}

/** Only sessions that are unclaimed and unexpired are usable as proof of guest ownership. */
export async function findActiveAnonymousSession(db: Database, tokenHash: string, now: Date) {
  const [session] = await db
    .select()
    .from(anonymousSessions)
    .where(
      and(
        eq(anonymousSessions.tokenHash, tokenHash),
        isNull(anonymousSessions.claimedAt),
        gt(anonymousSessions.expiresAt, now),
      ),
    )
    .limit(1);
  return session;
}

/**
 * Atomically marks a session as claimed. The `claimed_at is null` condition makes this a
 * compare-and-set: of several concurrent claims only one succeeds, so URLs are never
 * transferred twice. Returns whether this call won.
 */
export async function claimAnonymousSession(
  db: Database,
  values: { anonymousSessionId: string; userId: string; now: Date },
): Promise<boolean> {
  const claimed = await db
    .update(anonymousSessions)
    .set({ claimedAt: values.now, claimedByUserId: values.userId })
    .where(
      and(
        eq(anonymousSessions.id, values.anonymousSessionId),
        isNull(anonymousSessions.claimedAt),
        gt(anonymousSessions.expiresAt, values.now),
      ),
    )
    .returning({ id: anonymousSessions.id });
  return claimed.length > 0;
}
