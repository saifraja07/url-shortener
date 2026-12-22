import { Hono } from 'hono';
import type { AppEnv } from '../../app-env';
import { getHealth, getReadinessStatus } from './health.controller';

export const healthRoutes = new Hono<AppEnv>()
  .get('/', getHealth)
  .get('/ready', getReadinessStatus);
