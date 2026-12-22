import type { GuestSessionContext } from '../../app-env';
import { GUEST_SESSION_TTL_MS } from '../../config/session.config';
import type { Database } from '../../db/client';
import { generateSessionToken, hashSessionToken } from '../../lib/session-token';
import { findActiveAnonymousSession, insertAnonymousSession } from './guest.repository';

export interface StartedGuestSession {
  /** Raw token: must only be sent to the client via the HttpOnly cookie. */
  token: string;
  session: GuestSessionContext;
}

export async function startGuestSession(
  db: Database,
  now = new Date(),
): Promise<StartedGuestSession> {
  const token = generateSessionToken();
  const session = await insertAnonymousSession(db, {
    tokenHash: await hashSessionToken(token),
    expiresAt: new Date(now.getTime() + GUEST_SESSION_TTL_MS),
  });

  return { token, session: { id: session.id, expiresAt: session.expiresAt } };
}

export async function findGuestSession(
  db: Database,
  token: string,
  now = new Date(),
): Promise<GuestSessionContext | undefined> {
  const session = await findActiveAnonymousSession(db, await hashSessionToken(token), now);
  return session && { id: session.id, expiresAt: session.expiresAt };
}
