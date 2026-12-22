import { createMiddleware } from 'hono/factory';
import { ERROR_CODES } from '@url-shortener/shared';
import type { AppEnv } from '../app-env';
import { AppError } from '../lib/app-error';

const SAFE_METHODS: readonly string[] = ['GET', 'HEAD', 'OPTIONS'];

/**
 * CSRF defence for cookie-authenticated, state-changing requests: browsers always attach an
 * Origin header to cross-site unsafe requests, so a mismatching Origin is rejected. Requests
 * without an Origin (non-browser clients) cannot be driven by a victim's cookies.
 */
export const originCheckMiddleware = createMiddleware<AppEnv>(async (c, next) => {
  const origin = c.req.header('Origin');
  const isUnsafeMethod = !SAFE_METHODS.includes(c.req.method);

  if (isUnsafeMethod && origin !== undefined && origin !== c.env.WEB_ORIGIN) {
    throw new AppError(ERROR_CODES.ORIGIN_NOT_ALLOWED, 'Origin is not allowed.', 403);
  }

  await next();
});
