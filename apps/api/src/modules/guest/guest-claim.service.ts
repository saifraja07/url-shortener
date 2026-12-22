import type { Database } from '../../db/client';
import { urls } from '../../db/schema';
import { eq } from 'drizzle-orm';
import { claimAnonymousSession } from './guest.repository';

export interface ClaimGuestUrlsInput {
  anonymousSessionId: string;
  userId: string;
  now: Date;
}

/**
 * Moves every URL owned by a guest session to a user and retires the session. Must run inside
 * the caller's transaction so the transfer and the session retirement succeed or fail together.
 * Short codes are untouched. Returns the number of URLs transferred (0 if the session was
 * already claimed, expired or unknown, which makes repeated claims harmless).
 */
export async function claimGuestUrls(tx: Database, input: ClaimGuestUrlsInput): Promise<number> {
  const won = await claimAnonymousSession(tx, input);
  if (!won) return 0;

  const transferred = await tx
    .update(urls)
    .set({ ownerUserId: input.userId, ownerAnonymousSessionId: null })
    .where(eq(urls.ownerAnonymousSessionId, input.anonymousSessionId))
    .returning({ id: urls.id });
  return transferred.length;
}
