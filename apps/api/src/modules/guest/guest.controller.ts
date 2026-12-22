import type { Context } from 'hono';
import type { GuestSessionResponse } from '@url-shortener/shared';
import type { AppEnv, GuestSessionContext } from '../../app-env';
import { resolveGuestSession } from './guest-session.resolver';

function toSessionResponse({ expiresAt }: GuestSessionContext) {
  const body: GuestSessionResponse = { data: { expiresAt: expiresAt.toISOString() } };
  return body;
}

export async function startOrResumeGuestSession(c: Context<AppEnv>) {
  const session = await resolveGuestSession(c, { createIfMissing: true });
  return c.json(toSessionResponse(session));
}

export function getGuestSession(c: Context<AppEnv>) {
  return c.json(toSessionResponse(c.var.guestSession));
}
