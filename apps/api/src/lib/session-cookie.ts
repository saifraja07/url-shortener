import type { Context } from 'hono';
import { deleteCookie, getCookie, setCookie } from 'hono/cookie';
import type { AppEnv } from '../app-env';

function isProduction(c: Context<AppEnv>): boolean {
  return c.env.APP_ENV === 'production';
}

export function readSessionCookie(c: Context<AppEnv>, name: string): string | undefined {
  return getCookie(c, name);
}

export function writeSessionCookie(
  c: Context<AppEnv>,
  name: string,
  token: string,
  expiresAt: Date,
): void {
  setCookie(c, name, token, {
    httpOnly: true,
    secure: isProduction(c),
    // Lax assumes the web app and API are served from the same site (same registrable domain).
    sameSite: 'Lax',
    path: '/',
    expires: expiresAt,
  });
}

export function clearSessionCookie(c: Context<AppEnv>, name: string): void {
  deleteCookie(c, name, { path: '/', secure: isProduction(c) });
}
