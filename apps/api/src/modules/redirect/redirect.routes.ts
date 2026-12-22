import { Hono } from 'hono';
import type { AppEnv } from '../../app-env';
import { redirectToDestination } from './redirect.controller';

export const redirectRoutes = new Hono<AppEnv>().get(
  '/:code{[A-Za-z0-9_-]+}',
  redirectToDestination,
);
