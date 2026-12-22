import type { Context } from 'hono';
import type { AppEnv } from '../../app-env';
import { resolveAuthenticatedUser } from '../auth/auth-session.resolver';
import { resolveGuestSession } from '../guest/guest-session.resolver';
import type { UrlOwner } from './url-owner';

/**
 * Works out who owns the request: a signed-in user takes precedence over any guest session.
 * With createIfMissing, a visitor with neither gets a new guest session; otherwise it rejects.
 */
export async function resolveUrlOwner(
  c: Context<AppEnv>,
  options: { createIfMissing: boolean },
): Promise<UrlOwner> {
  const user = await resolveAuthenticatedUser(c);
  if (user) return { type: 'user', userId: user.id };

  const session = await resolveGuestSession(c, options);
  return { type: 'guest', anonymousSessionId: session.id };
}
