import type { Context } from 'hono';
import { createMiddleware } from 'hono/factory';
import { API_VERSION_PREFIX, ERROR_CODES } from '@url-shortener/shared';
import type { AppEnv } from '../app-env';
import { RATE_LIMIT_PERIOD_SECONDS } from '../config/rate-limit.config';
import { createErrorBody } from '../lib/error-body';

const SAFE_METHODS: readonly string[] = ['GET', 'HEAD', 'OPTIONS'];
const UNKNOWN_CLIENT_KEY = 'unknown';

type LimiterSelector = (c: Context<AppEnv>) => RateLimit | undefined;

/**
 * Per-client-IP rate limiting backed by Cloudflare's rate-limit binding. The IP is only used as
 * an ephemeral counter key and is never stored by this application.
 *
 * Limits are enforced per Cloudflare location and are eventually consistent: this is abuse
 * protection, not an exact quota. If the limiter itself fails, requests are allowed (fail open)
 * so a limiter outage cannot take the service down.
 */
function createRateLimitMiddleware(selectLimiter: LimiterSelector) {
  return createMiddleware<AppEnv>(async (c, next) => {
    const limiter = selectLimiter(c);
    if (!limiter) {
      await next();
      return;
    }

    const key = c.req.header('CF-Connecting-IP') ?? UNKNOWN_CLIENT_KEY;
    const outcome = await limiter.limit({ key }).catch((error: unknown) => {
      console.error('Rate limiter failed; allowing request', error);
      return { success: true };
    });

    if (!outcome.success) {
      return c.json(
        createErrorBody(ERROR_CODES.RATE_LIMITED, 'Too many requests. Please slow down.'),
        429,
        { 'Retry-After': String(RATE_LIMIT_PERIOD_SECONDS) },
      );
    }

    await next();
  });
}

/** Writes get a much stricter budget than reads. Liveness/readiness probes are exempt. */
export const apiRateLimit = createRateLimitMiddleware((c) => {
  if (c.req.path.startsWith(`${API_VERSION_PREFIX}/health`)) return undefined;
  return SAFE_METHODS.includes(c.req.method) ? c.env.READ_RATE_LIMITER : c.env.WRITE_RATE_LIMITER;
});

export const redirectRateLimit = createRateLimitMiddleware((c) => c.env.READ_RATE_LIMITER);

export const authRateLimit = createRateLimitMiddleware((c) => c.env.AUTH_RATE_LIMITER);
