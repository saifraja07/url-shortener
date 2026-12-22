import type { Context } from 'hono';
import { ERROR_CODES } from '@url-shortener/shared';
import type { AppEnv, GuestSessionContext } from '../../app-env';
import { AppError } from '../../lib/app-error';
import { readGuestSessionToken, writeGuestSessionCookie } from './guest-session-cookie';
import { findGuestSession, startGuestSession } from './guest.service';

/** Returns the guest session named by the cookie, if it is valid. Never creates anything. */
export async function peekGuestSession(
  c: Context<AppEnv>,
): Promise<GuestSessionContext | undefined> {
  const token = readGuestSessionToken(c);
  return token === undefined ? undefined : findGuestSession(c.var.db, token);
}

/**
 * Resolves the guest session from the HttpOnly cookie. The session id is always derived on the
 * server from the cookie's token hash, never accepted from the client.
 *
 * createIfMissing: start a new session (and set the cookie) when none is valid; otherwise reject.
 */
export async function resolveGuestSession(
  c: Context<AppEnv>,
  options: { createIfMissing: boolean },
): Promise<GuestSessionContext> {
  const existing = await peekGuestSession(c);
  if (existing) return existing;

  if (!options.createIfMissing) {
    throw new AppError(
      ERROR_CODES.GUEST_SESSION_REQUIRED,
      'A valid guest session is required.',
      401,
    );
  }

  const started = await startGuestSession(c.var.db);
  writeGuestSessionCookie(c, started.token, started.session.expiresAt);
  return started.session;
}
