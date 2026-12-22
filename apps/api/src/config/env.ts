export type AppEnvironment = 'development' | 'production';

export interface Bindings {
  APP_ENV: AppEnvironment;
  /** The single browser origin allowed to call the API with credentials. */
  WEB_ORIGIN: string;
  /** Public base URL under which short links are served, without a trailing slash. */
  SHORT_URL_BASE: string;
  /** Cloudflare rate-limit bindings, keyed per client IP. See wrangler.jsonc `ratelimits`. */
  WRITE_RATE_LIMITER: RateLimit;
  READ_RATE_LIMITER: RateLimit;
  /** Stricter budget for the CPU-heavy register and login endpoints. */
  AUTH_RATE_LIMITER: RateLimit;
  HYPERDRIVE: Hyperdrive;
}
