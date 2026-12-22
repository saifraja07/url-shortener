import type { Context } from 'hono';
import type { AuthUser } from '@url-shortener/shared';
import type { AppEnv } from '../../app-env';
import { toAuthUser } from './auth-user.mapper';
import { readAuthSessionToken } from './auth-session-cookie';
import { findUserBySessionToken, isSessionTouchDue, touchSession } from './auth.service';

/** Returns the signed-in user named by the session cookie, or undefined. Never throws for guests. */
export async function resolveAuthenticatedUser(c: Context<AppEnv>): Promise<AuthUser | undefined> {
  const token = readAuthSessionToken(c);
  if (token === undefined) return undefined;

  const found = await findUserBySessionToken(c.var.db, token);
  if (!found) return undefined;

  const now = new Date();
  if (isSessionTouchDue(found.session.lastUsedAt, now)) {
    // Refresh "last active" at most hourly, after the response, and never let it fail a request.
    c.var.runInBackground(
      touchSession(c.var.db, found.session.id, now).catch((error: unknown) => {
        console.error('Failed to refresh session activity', error);
      }),
    );
  }
  return toAuthUser(found.user);
}
