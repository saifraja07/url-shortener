import type { Context } from 'hono';
import type { AppEnv } from '../../app-env';
import { getLiveness, getReadiness } from './health.service';

export function getHealth(c: Context<AppEnv>) {
  return c.json({ data: getLiveness() });
}

export async function getReadinessStatus(c: Context<AppEnv>) {
  const readiness = await getReadiness(c.var.db);
  return c.json({ data: readiness }, readiness.status === 'ok' ? 200 : 503);
}
