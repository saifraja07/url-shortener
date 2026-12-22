import { createMiddleware } from 'hono/factory';
import type { AppEnv } from '../app-env';
import { resolveGuestSession } from '../modules/guest/guest-session.resolver';

/**
 * Requires a valid guest session. Routes that may start a session must call
 * resolveGuestSession themselves, after validating the request, so that invalid or abusive
 * requests never create database rows.
 */
export const requireGuestSession = createMiddleware<AppEnv>(async (c, next) => {
  c.set('guestSession', await resolveGuestSession(c, { createIfMissing: false }));
  await next();
});
