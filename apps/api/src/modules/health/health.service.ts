import type { HealthResponse, ReadinessResponse } from '@url-shortener/shared';
import type { Database } from '../../db/client';
import { pingDatabase } from './health.repository';

export function getLiveness(): HealthResponse['data'] {
  return { status: 'ok', timestamp: new Date().toISOString() };
}

export async function getReadiness(db: Database): Promise<ReadinessResponse['data']> {
  const isDatabaseReachable = await pingDatabase(db).then(
    () => true,
    (error: unknown) => {
      console.error('Readiness database check failed', error);
      return false;
    },
  );

  return {
    status: isDatabaseReachable ? 'ok' : 'degraded',
    timestamp: new Date().toISOString(),
    checks: { database: isDatabaseReachable ? 'ok' : 'degraded' },
  };
}
