import { createMiddleware } from 'hono/factory';
import { ERROR_CODES } from '@url-shortener/shared';
import type { AppEnv } from '../app-env';
import { AppError } from '../lib/app-error';
import { resolveAuthenticatedUser } from '../modules/auth/auth-session.resolver';

export const requireAuth = createMiddleware<AppEnv>(async (c, next) => {
  const user = await resolveAuthenticatedUser(c);
  if (!user) {
    throw new AppError(ERROR_CODES.UNAUTHENTICATED, 'You need to sign in.', 401);
  }

  c.set('user', user);
  await next();
});
