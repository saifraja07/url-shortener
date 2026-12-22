import { createApp, type AppOptions } from '../../src/app';
import type { Bindings } from '../../src/config/env';
import { createPasswordHasher, type PasswordHasher } from '../../src/lib/password-hasher';
import type { TestDatabase } from './test-database';

export const TEST_WEB_ORIGIN = 'http://localhost:5173';
export const TEST_SHORT_URL_BASE = 'https://sho.rt';

/** A no-op execution context for tests that never run background work. */
export const executionContext = {
  waitUntil: () => undefined,
  passThroughOnException: () => undefined,
} as unknown as ExecutionContext;

export const allowAllRateLimiter: RateLimit = {
  limit: () => Promise.resolve({ success: true }),
};

export function createTestBindings(overrides: Partial<Bindings> = {}): Bindings {
  // Only connectionString is read from Hyperdrive, and only by the default provider.
  const hyperdrive = { connectionString: 'postgresql://unused' } as unknown as Hyperdrive;
  return {
    APP_ENV: 'development',
    WEB_ORIGIN: TEST_WEB_ORIGIN,
    SHORT_URL_BASE: TEST_SHORT_URL_BASE,
    WRITE_RATE_LIMITER: allowAllRateLimiter,
    READ_RATE_LIMITER: allowAllRateLimiter,
    AUTH_RATE_LIMITER: allowAllRateLimiter,
    HYPERDRIVE: hyperdrive,
    ...overrides,
  };
}

/** Deliberately cheap Argon2 parameters: production-strength hashing would make tests crawl. */
export const FAST_TEST_PASSWORD_HASHER = createPasswordHasher({
  memoryKiB: 8,
  iterations: 1,
  parallelism: 1,
});

export interface TestRequestOptions {
  /** Simulates Cloudflare's request.cf.country. */
  country?: string;
}

/**
 * Runs the real app (routing, middleware, error handling) against the given test database.
 * Work registered with waitUntil (background analytics, connection close) is captured, and
 * `settle()` waits for it, so tests can assert on it deterministically.
 */
export function createTestClient(
  db: TestDatabase,
  overrides: Partial<Bindings> = {},
  passwordHasher: PasswordHasher = FAST_TEST_PASSWORD_HASHER,
  appOptions: Partial<AppOptions> = {},
) {
  const pending: Promise<unknown>[] = [];
  const context = {
    waitUntil: (task: Promise<unknown>) => {
      pending.push(task);
    },
    passThroughOnException: () => undefined,
  } as unknown as ExecutionContext;

  const app = createApp({
    databaseProvider: () => ({ db, close: () => Promise.resolve() }),
    passwordHasher,
    ...appOptions,
  });
  const bindings = createTestBindings(overrides);

  return {
    request: (path: string, init: RequestInit = {}, options: TestRequestOptions = {}) => {
      const request = new Request(new URL(path, 'http://localhost'), init);
      if (options.country !== undefined) {
        Object.defineProperty(request, 'cf', { value: { country: options.country } });
      }
      return Promise.resolve(app.request(request, undefined, bindings, context));
    },
    /** Waits for all background work (e.g. click recording) started so far. */
    settle: async () => {
      await Promise.all(pending.splice(0));
    },
  };
}

/** Extracts "name=value" for one cookie from a response, ready to send back as a Cookie header. */
export function extractCookie(response: Response, name: string): string | undefined {
  return response.headers
    .getSetCookie()
    .map((setCookie) => setCookie.split(';')[0])
    .find((pair) => pair?.startsWith(`${name}=`));
}

export function jsonRequest(
  method: string,
  body: unknown,
  headers: Record<string, string> = {},
): RequestInit {
  return {
    method,
    headers: { 'Content-Type': 'application/json', ...headers },
    body: JSON.stringify(body),
  };
}
