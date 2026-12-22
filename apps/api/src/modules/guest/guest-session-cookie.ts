import type { Context } from 'hono';
import type { AppEnv } from '../../app-env';
import { GUEST_SESSION_COOKIE_NAME } from '../../config/session.config';
import {
  clearSessionCookie,
  readSessionCookie,
  writeSessionCookie,
} from '../../lib/session-cookie';

export function readGuestSessionToken(c: Context<AppEnv>): string | undefined {
  return readSessionCookie(c, GUEST_SESSION_COOKIE_NAME);
}

export function writeGuestSessionCookie(c: Context<AppEnv>, token: string, expiresAt: Date): void {
  writeSessionCookie(c, GUEST_SESSION_COOKIE_NAME, token, expiresAt);
}

export function clearGuestSessionCookie(c: Context<AppEnv>): void {
  clearSessionCookie(c, GUEST_SESSION_COOKIE_NAME);
}
