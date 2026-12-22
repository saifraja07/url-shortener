import type { Context } from 'hono';
import type { AppEnv } from '../../app-env';
import { AUTH_SESSION_COOKIE_NAME } from '../../config/auth.config';
import {
  clearSessionCookie,
  readSessionCookie,
  writeSessionCookie,
} from '../../lib/session-cookie';

export function readAuthSessionToken(c: Context<AppEnv>): string | undefined {
  return readSessionCookie(c, AUTH_SESSION_COOKIE_NAME);
}

export function writeAuthSessionCookie(c: Context<AppEnv>, token: string, expiresAt: Date): void {
  writeSessionCookie(c, AUTH_SESSION_COOKIE_NAME, token, expiresAt);
}

export function clearAuthSessionCookie(c: Context<AppEnv>): void {
  clearSessionCookie(c, AUTH_SESSION_COOKIE_NAME);
}
