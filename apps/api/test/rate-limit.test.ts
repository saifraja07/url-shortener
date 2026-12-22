import { afterAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { apiErrorSchema } from '@url-shortener/shared';
import { anonymousSessions, urls } from '../src/db/schema';
import { insertAnonymousSession, insertUrl } from './helpers/factories';
import { createTestClient, jsonRequest } from './helpers/test-app';
import { createTestDatabase } from './helpers/test-database';

const testDatabase = await createTestDatabase();
const { db } = testDatabase;

beforeEach(async () => {
  await testDatabase.resetData();
});
afterAll(async () => {
  await testDatabase.close();
});

function recordingLimiter(success: boolean) {
  const keys: string[] = [];
  const limiter: RateLimit = {
    limit: ({ key }) => {
      keys.push(key);
      return Promise.resolve({ success });
    },
  };
  return { limiter, keys };
}

const NEW_URL_BODY = { originalUrl: 'https://example.com' };

describe('rate limiting', () => {
  it('applies the write limiter to unsafe methods, keyed by client IP', async () => {
    const write = recordingLimiter(true);
    const read = recordingLimiter(true);
    const client = createTestClient(db, {
      WRITE_RATE_LIMITER: write.limiter,
      READ_RATE_LIMITER: read.limiter,
    });

    await client.request(
      '/api/v1/urls',
      jsonRequest('POST', NEW_URL_BODY, { 'CF-Connecting-IP': '203.0.113.7' }),
    );

    expect(write.keys).toEqual(['203.0.113.7']);
    expect(read.keys).toEqual([]);
  });

  it('applies the read limiter to API reads and redirects', async () => {
    const session = await insertAnonymousSession(db);
    await insertUrl(db, { ownerAnonymousSessionId: session.id, shortCode: 'abc1234' });
    const write = recordingLimiter(true);
    const read = recordingLimiter(true);
    const client = createTestClient(db, {
      WRITE_RATE_LIMITER: write.limiter,
      READ_RATE_LIMITER: read.limiter,
    });

    await client.request('/api/v1/urls');
    await client.request('/abc1234', { headers: { 'CF-Connecting-IP': '198.51.100.2' } });

    expect(read.keys).toEqual(['unknown', '198.51.100.2']);
    expect(write.keys).toEqual([]);
  });

  it('answers 429 with Retry-After and does no work when the write limit is hit', async () => {
    const client = createTestClient(db, { WRITE_RATE_LIMITER: recordingLimiter(false).limiter });

    const response = await client.request('/api/v1/urls', jsonRequest('POST', NEW_URL_BODY));

    expect(response.status).toBe(429);
    expect(response.headers.get('Retry-After')).toBe('60');
    expect(apiErrorSchema.parse(await response.json()).error.code).toBe('RATE_LIMITED');
    expect(await db.select().from(urls)).toHaveLength(0);
    expect(await db.select().from(anonymousSessions)).toHaveLength(0);
  });

  it('answers 429 for redirects when the read limit is hit', async () => {
    const session = await insertAnonymousSession(db);
    await insertUrl(db, { ownerAnonymousSessionId: session.id, shortCode: 'abc1234' });
    const client = createTestClient(db, { READ_RATE_LIMITER: recordingLimiter(false).limiter });

    expect((await client.request('/abc1234')).status).toBe(429);
  });

  it('never rate limits health checks', async () => {
    const deny = recordingLimiter(false).limiter;
    const client = createTestClient(db, { READ_RATE_LIMITER: deny, WRITE_RATE_LIMITER: deny });

    expect((await client.request('/api/v1/health')).status).toBe(200);
  });

  it('fails open when the limiter itself errors', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const broken: RateLimit = { limit: () => Promise.reject(new Error('limiter down')) };
    const client = createTestClient(db, { WRITE_RATE_LIMITER: broken });

    const response = await client.request('/api/v1/urls', jsonRequest('POST', NEW_URL_BODY));

    expect(response.status).toBe(201);
  });
});

describe('request body limit', () => {
  it('rejects oversized bodies with 413', async () => {
    const client = createTestClient(db);
    const oversized = { originalUrl: `https://example.com/${'a'.repeat(20_000)}` };

    const response = await client.request('/api/v1/urls', jsonRequest('POST', oversized));

    expect(response.status).toBe(413);
    expect(apiErrorSchema.parse(await response.json()).error.code).toBe('PAYLOAD_TOO_LARGE');
  });
});
