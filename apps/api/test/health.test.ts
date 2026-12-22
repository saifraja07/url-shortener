import { describe, expect, it, vi } from 'vitest';
import {
  apiErrorSchema,
  healthResponseSchema,
  readinessResponseSchema,
} from '@url-shortener/shared';
import { createApp } from '../src/app';
import { createTestBindings, executionContext } from './helpers/test-app';

function bindingsWithConnection(connectionString: string) {
  return createTestBindings({ HYPERDRIVE: { connectionString } as unknown as Hyperdrive });
}

describe('GET /api/v1/health', () => {
  it('returns ok without touching the database', async () => {
    const response = await createApp().request(
      '/api/v1/health',
      {},
      bindingsWithConnection('postgresql://invalid'),
    );

    expect(response.status).toBe(200);
    expect(healthResponseSchema.parse(await response.json()).data.status).toBe('ok');
  });

  it('sets security headers', async () => {
    const response = await createApp().request('/api/v1/health', {}, createTestBindings());

    expect(response.headers.get('X-Content-Type-Options')).toBe('nosniff');
    expect(response.headers.get('X-Frame-Options')).toBeTruthy();
  });
});

describe('GET /api/v1/health/ready', () => {
  it('returns 503 with a degraded status when the database is unreachable', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const response = await createApp().request(
      '/api/v1/health/ready',
      {},
      bindingsWithConnection('postgresql://user:pass@127.0.0.1:1/none'),
      executionContext,
    );

    expect(response.status).toBe(503);
    const body = readinessResponseSchema.parse(await response.json());
    expect(body.data.checks.database).toBe('degraded');
  });
});

describe('unknown routes', () => {
  it('returns the standard error envelope', async () => {
    const response = await createApp().request('/api/v1/nope', {}, createTestBindings());

    expect(response.status).toBe(404);
    expect(apiErrorSchema.parse(await response.json()).error.code).toBe('NOT_FOUND');
  });
});
