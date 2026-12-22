import { Hono } from 'hono';
import { secureHeaders } from 'hono/secure-headers';
import { API_VERSION_PREFIX } from '@url-shortener/shared';
import type { AppEnv } from './app-env';
import { requestBodyLimit } from './middleware/body-limit.middleware';
import { corsMiddleware } from './middleware/cors.middleware';
import {
  createDatabaseMiddleware,
  createHyperdriveDatabase,
  type DatabaseProvider,
} from './middleware/database.middleware';
import { handleError, handleNotFound } from './middleware/error-handler';
import { originCheckMiddleware } from './middleware/origin-check.middleware';
import { apiRateLimit, redirectRateLimit } from './middleware/rate-limit.middleware';
import { createPasswordHasher, type PasswordHasher } from './lib/password-hasher';
import { authRoutes } from './modules/auth/auth.routes';
import { guestRoutes } from './modules/guest/guest.routes';
import { healthRoutes } from './modules/health/health.routes';
import { qrRoutes } from './modules/qr/qr.routes';
import { redirectRoutes } from './modules/redirect/redirect.routes';
import { usersRoutes } from './modules/users/users.routes';
import { urlsRoutes } from './modules/urls/urls.routes';

export interface AppOptions {
  /** Overridable so tests can run the full app against an in-process database. */
  databaseProvider?: DatabaseProvider;
  /** Overridable so tests can use cheap Argon2 parameters. */
  passwordHasher?: PasswordHasher;
}

export function createApp(options: AppOptions = {}) {
  const app = new Hono<AppEnv>();
  const withDatabase = createDatabaseMiddleware(
    options.databaseProvider ?? createHyperdriveDatabase,
  );

  const passwordHasher = options.passwordHasher ?? createPasswordHasher();

  app.onError(handleError);
  app.notFound(handleNotFound);

  app.use(secureHeaders());
  app.use(async (c, next) => {
    c.set('passwordHasher', passwordHasher);
    await next();
  });
  app.use(`${API_VERSION_PREFIX}/*`, corsMiddleware);
  app.use(`${API_VERSION_PREFIX}/*`, originCheckMiddleware, requestBodyLimit, apiRateLimit);
  app.use('/:code{[A-Za-z0-9_-]+}', redirectRateLimit);

  // Liveness never touches the database; everything else gets a request-scoped connection.
  app.use(`${API_VERSION_PREFIX}/health/ready`, withDatabase);
  app.use(`${API_VERSION_PREFIX}/auth/*`, withDatabase);
  app.use(`${API_VERSION_PREFIX}/guest/*`, withDatabase);
  app.use(`${API_VERSION_PREFIX}/urls/*`, withDatabase);
  app.use(`${API_VERSION_PREFIX}/users/*`, withDatabase);
  app.use('/:code{[A-Za-z0-9_-]+}', withDatabase);

  app.route(`${API_VERSION_PREFIX}/health`, healthRoutes);
  app.route(`${API_VERSION_PREFIX}/auth`, authRoutes);
  app.route(`${API_VERSION_PREFIX}/guest`, guestRoutes);
  app.route(`${API_VERSION_PREFIX}/urls/:id/qr`, qrRoutes);
  app.route(`${API_VERSION_PREFIX}/urls`, urlsRoutes);
  app.route(`${API_VERSION_PREFIX}/users`, usersRoutes);
  app.route('/', redirectRoutes);

  return app;
}
