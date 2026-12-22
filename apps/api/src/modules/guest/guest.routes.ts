import { Hono } from 'hono';
import type { AppEnv } from '../../app-env';
import { requireGuestSession } from '../../middleware/guest-session.middleware';
import { getGuestSession, startOrResumeGuestSession } from './guest.controller';

export const guestRoutes = new Hono<AppEnv>()
  .post('/session', startOrResumeGuestSession)
  .get('/me', requireGuestSession, getGuestSession);
