import {
  DEFAULT_DEVICE_LABEL,
  ERROR_CODES,
  type LoginInput,
  type RegisterInput,
  type SessionResource,
} from '@url-shortener/shared';
import type { GuestSessionContext } from '../../app-env';
import { AUTH_SESSION_TTL_MS } from '../../config/auth.config';
import type { Database } from '../../db/client';
import type { UserRecord } from '../../db/schema';
import { AppError } from '../../lib/app-error';
import type { PasswordHasher } from '../../lib/password-hasher';
import { isUniqueViolation } from '../../lib/postgres-error';
import { generateSessionToken, hashSessionToken } from '../../lib/session-token';
import { claimGuestUrls } from '../guest/guest-claim.service';
import {
  deleteAuthSession,
  deleteOtherSessionsOfUser,
  deleteSessionOfUser,
  findUserByActiveSession,
  findUserByEmail,
  insertAuthSession,
  insertUser,
  listActiveSessions,
  touchAuthSession,
} from './auth.repository';

export const USERS_EMAIL_UNIQUE_CONSTRAINT = 'users_email_unique';

export interface AuthenticationResult {
  user: UserRecord;
  /** Raw token: must only be sent to the client via the HttpOnly cookie. */
  sessionToken: string;
  sessionExpiresAt: Date;
  claimedUrlCount: number;
}

function invalidCredentials(): AppError {
  // One message for "no such account" and "wrong password", so accounts cannot be enumerated.
  return new AppError(ERROR_CODES.INVALID_CREDENTIALS, 'Incorrect email or password.', 401);
}

/** Creates the session and, when a valid guest session is supplied, claims its URLs. */
async function startAuthenticatedSession(
  tx: Database,
  user: UserRecord,
  guestSession: GuestSessionContext | undefined,
  deviceLabel: string,
  now: Date,
): Promise<AuthenticationResult> {
  const claimedUrlCount = guestSession
    ? await claimGuestUrls(tx, { anonymousSessionId: guestSession.id, userId: user.id, now })
    : 0;

  const sessionToken = generateSessionToken();
  const sessionExpiresAt = new Date(now.getTime() + AUTH_SESSION_TTL_MS);
  await insertAuthSession(tx, {
    userId: user.id,
    tokenHash: await hashSessionToken(sessionToken),
    expiresAt: sessionExpiresAt,
    deviceLabel,
  });

  return { user, sessionToken, sessionExpiresAt, claimedUrlCount };
}

export async function registerUser(
  db: Database,
  hasher: PasswordHasher,
  input: RegisterInput,
  guestSession: GuestSessionContext | undefined,
  deviceLabel = DEFAULT_DEVICE_LABEL,
  now = new Date(),
): Promise<AuthenticationResult> {
  // Hash before opening the transaction: it is CPU-heavy and must not hold a connection.
  const passwordHash = await hasher.hash(input.password);

  try {
    // Account creation, URL claiming and session creation succeed or fail together.
    return await db.transaction(async (tx) => {
      const user = await insertUser(tx, {
        email: input.email,
        passwordHash,
        displayName: input.displayName ?? null,
      });
      return startAuthenticatedSession(tx, user, guestSession, deviceLabel, now);
    });
  } catch (error) {
    // The unique constraint, not a prior lookup, decides: this is safe under concurrent signups.
    if (isUniqueViolation(error, USERS_EMAIL_UNIQUE_CONSTRAINT)) {
      throw new AppError(
        ERROR_CODES.EMAIL_ALREADY_REGISTERED,
        'An account with this email already exists.',
        409,
      );
    }
    throw error;
  }
}

export async function loginUser(
  db: Database,
  hasher: PasswordHasher,
  input: LoginInput,
  guestSession: GuestSessionContext | undefined,
  deviceLabel = DEFAULT_DEVICE_LABEL,
  now = new Date(),
): Promise<AuthenticationResult> {
  const user = await findUserByEmail(db, input.email);

  if (!user) {
    await hasher.verifyAgainstDummy(input.password);
    throw invalidCredentials();
  }
  if (!(await hasher.verify(input.password, user.passwordHash))) throw invalidCredentials();

  return db.transaction((tx) =>
    startAuthenticatedSession(tx, user, guestSession, deviceLabel, now),
  );
}

export async function findUserBySessionToken(db: Database, token: string, now = new Date()) {
  return findUserByActiveSession(db, await hashSessionToken(token), now);
}

/** How stale last_used_at may get before a request refreshes it (avoids a write per request). */
export const SESSION_TOUCH_INTERVAL_MS = 60 * 60 * 1000;

export function isSessionTouchDue(lastUsedAt: Date, now: Date): boolean {
  return now.getTime() - lastUsedAt.getTime() >= SESSION_TOUCH_INTERVAL_MS;
}

export function touchSession(db: Database, sessionId: string, now = new Date()) {
  return touchAuthSession(db, sessionId, now);
}

export async function listSessionsOfUser(
  db: Database,
  userId: string,
  currentToken: string,
  now = new Date(),
): Promise<SessionResource[]> {
  const rows = await listActiveSessions(db, userId, await hashSessionToken(currentToken), now);
  return rows.map((row) => ({
    id: row.id,
    deviceLabel: row.deviceLabel,
    createdAt: row.createdAt.toISOString(),
    lastUsedAt: row.lastUsedAt.toISOString(),
    expiresAt: row.expiresAt.toISOString(),
    isCurrent: row.isCurrent,
  }));
}

/** Returns whether the revoked session was the caller's own (so the cookie can be cleared). */
export async function revokeSessionOfUser(
  db: Database,
  userId: string,
  sessionId: string,
  currentToken: string,
): Promise<{ wasCurrent: boolean }> {
  const result = await deleteSessionOfUser(
    db,
    userId,
    sessionId,
    await hashSessionToken(currentToken),
  );
  if (!result) {
    throw new AppError(ERROR_CODES.NOT_FOUND, 'This session does not exist.', 404);
  }
  return result;
}

export async function revokeOtherSessionsOfUser(
  db: Database,
  userId: string,
  currentToken: string,
): Promise<number> {
  return deleteOtherSessionsOfUser(db, userId, await hashSessionToken(currentToken));
}

export async function endSession(db: Database, token: string): Promise<void> {
  await deleteAuthSession(db, await hashSessionToken(token));
}
