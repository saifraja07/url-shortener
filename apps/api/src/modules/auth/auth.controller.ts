import type { Context } from 'hono';
import {
  loginSchema,
  registerSchema,
  type AuthSuccessResponse,
  type CurrentUserResponse,
  type SessionListResponse,
} from '@url-shortener/shared';
import type { AppEnv } from '../../app-env';
import { parseJsonBody } from '../../lib/request-validation';
import { z } from 'zod';
import { AppError } from '../../lib/app-error';
import { ERROR_CODES } from '@url-shortener/shared';
import { describeDevice } from '../../lib/user-agent-classifier';
import { clearGuestSessionCookie, readGuestSessionToken } from '../guest/guest-session-cookie';
import { peekGuestSession } from '../guest/guest-session.resolver';
import { toAuthUser } from './auth-user.mapper';
import {
  clearAuthSessionCookie,
  readAuthSessionToken,
  writeAuthSessionCookie,
} from './auth-session-cookie';
import {
  endSession,
  listSessionsOfUser,
  loginUser,
  registerUser,
  revokeOtherSessionsOfUser,
  revokeSessionOfUser,
  type AuthenticationResult,
} from './auth.service';

function respondWithSession(c: Context<AppEnv>, result: AuthenticationResult, status: 200 | 201) {
  writeAuthSessionCookie(c, result.sessionToken, result.sessionExpiresAt);
  // The guest token is spent (or was never valid) once someone authenticates: drop it either way.
  if (readGuestSessionToken(c) !== undefined) clearGuestSessionCookie(c);
  c.header('Cache-Control', 'no-store');

  const body: AuthSuccessResponse = {
    data: { user: toAuthUser(result.user), claimedUrlCount: result.claimedUrlCount },
  };
  return c.json(body, status);
}

export async function register(c: Context<AppEnv>) {
  const input = await parseJsonBody(c, registerSchema);
  const guestSession = await peekGuestSession(c);
  const result = await registerUser(
    c.var.db,
    c.var.passwordHasher,
    input,
    guestSession,
    describeDevice(c.req.header('User-Agent')),
  );
  return respondWithSession(c, result, 201);
}

export async function login(c: Context<AppEnv>) {
  const input = await parseJsonBody(c, loginSchema);
  const guestSession = await peekGuestSession(c);
  const result = await loginUser(
    c.var.db,
    c.var.passwordHasher,
    input,
    guestSession,
    describeDevice(c.req.header('User-Agent')),
  );
  return respondWithSession(c, result, 200);
}

export async function logout(c: Context<AppEnv>) {
  const token = readAuthSessionToken(c);
  if (token !== undefined) await endSession(c.var.db, token);

  clearAuthSessionCookie(c);
  c.header('Cache-Control', 'no-store');
  return c.body(null, 204);
}

export function getCurrentUser(c: Context<AppEnv>) {
  c.header('Cache-Control', 'no-store');
  const body: CurrentUserResponse = { data: { user: c.var.user } };
  return c.json(body);
}

const sessionIdSchema = z.uuid();

/** A malformed id can never exist, so it gets the same 404 as an unknown one. */
function parseSessionId(c: Context<AppEnv>): string {
  const parsed = sessionIdSchema.safeParse(c.req.param('id'));
  if (!parsed.success)
    throw new AppError(ERROR_CODES.NOT_FOUND, 'This session does not exist.', 404);
  return parsed.data;
}

/** requireAuth has already run, so a session cookie exists; this narrows its type. */
function currentSessionToken(c: Context<AppEnv>): string {
  return readAuthSessionToken(c) ?? '';
}

export async function listSessions(c: Context<AppEnv>) {
  c.header('Cache-Control', 'no-store');
  const body: SessionListResponse = {
    data: await listSessionsOfUser(c.var.db, c.var.user.id, currentSessionToken(c)),
  };
  return c.json(body);
}

export async function revokeSession(c: Context<AppEnv>) {
  const sessionId = parseSessionId(c);
  const { wasCurrent } = await revokeSessionOfUser(
    c.var.db,
    c.var.user.id,
    sessionId,
    currentSessionToken(c),
  );
  // Revoking your own session is signing out, so the cookie must go too.
  if (wasCurrent) clearAuthSessionCookie(c);
  c.header('Cache-Control', 'no-store');
  return c.body(null, 204);
}

export async function revokeOtherSessions(c: Context<AppEnv>) {
  await revokeOtherSessionsOfUser(c.var.db, c.var.user.id, currentSessionToken(c));
  c.header('Cache-Control', 'no-store');
  return c.body(null, 204);
}
