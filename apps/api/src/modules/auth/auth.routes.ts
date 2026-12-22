import { Hono } from 'hono';
import type { AppEnv } from '../../app-env';
import { requireAuth } from '../../middleware/require-auth.middleware';
import { authRateLimit } from '../../middleware/rate-limit.middleware';
import {
  getCurrentUser,
  listSessions,
  login,
  logout,
  register,
  revokeOtherSessions,
  revokeSession,
} from './auth.controller';

export const authRoutes = new Hono<AppEnv>()
  // Password hashing is CPU-heavy, so credential endpoints get a dedicated, stricter limiter.
  .post('/register', authRateLimit, register)
  .post('/login', authRateLimit, login)
  .post('/logout', logout)
  .get('/me', requireAuth, getCurrentUser)
  .get('/sessions', requireAuth, listSessions)
  // Registered before '/sessions/:id' is irrelevant (different shapes), but kept adjacent for clarity.
  .delete('/sessions', requireAuth, revokeOtherSessions)
  .delete('/sessions/:id', requireAuth, revokeSession);
