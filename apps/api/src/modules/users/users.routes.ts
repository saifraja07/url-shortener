import { Hono } from 'hono';
import type { AppEnv } from '../../app-env';
import { authRateLimit } from '../../middleware/rate-limit.middleware';
import { requireAuth } from '../../middleware/require-auth.middleware';
import {
  changePasswordHandler,
  deleteAccountHandler,
  updateProfileHandler,
} from './users.controller';

// Everything here needs a signed-in user. Each route can verify a password (CPU-heavy Argon2),
// so all of them share the strict credential limiter.
export const usersRoutes = new Hono<AppEnv>()
  .use(requireAuth, authRateLimit)
  .patch('/me', updateProfileHandler)
  .post('/me/password', changePasswordHandler)
  .delete('/me', deleteAccountHandler);
