import type { Context } from 'hono';
import {
  changePasswordSchema,
  deleteAccountSchema,
  updateProfileSchema,
  type CurrentUserResponse,
} from '@url-shortener/shared';
import type { AppEnv } from '../../app-env';
import { parseJsonBody } from '../../lib/request-validation';
import { clearAuthSessionCookie, readAuthSessionToken } from '../auth/auth-session-cookie';
import { toAuthUser } from '../auth/auth-user.mapper';
import { changePassword, deleteAccount, updateProfile } from './users.service';

export async function updateProfileHandler(c: Context<AppEnv>) {
  const input = await parseJsonBody(c, updateProfileSchema);
  const user = await updateProfile(c.var.db, c.var.passwordHasher, c.var.user.id, input);

  c.header('Cache-Control', 'no-store');
  const body: CurrentUserResponse = { data: { user: toAuthUser(user) } };
  return c.json(body);
}

export async function changePasswordHandler(c: Context<AppEnv>) {
  const input = await parseJsonBody(c, changePasswordSchema);
  // requireAuth has already run, so a session cookie exists.
  const token = readAuthSessionToken(c) ?? '';
  await changePassword(c.var.db, c.var.passwordHasher, c.var.user.id, token, input);

  c.header('Cache-Control', 'no-store');
  return c.body(null, 204);
}

export async function deleteAccountHandler(c: Context<AppEnv>) {
  const input = await parseJsonBody(c, deleteAccountSchema);
  await deleteAccount(c.var.db, c.var.passwordHasher, c.var.user.id, input);

  clearAuthSessionCookie(c);
  c.header('Cache-Control', 'no-store');
  return c.body(null, 204);
}
