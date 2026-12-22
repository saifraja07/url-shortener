import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { apiErrorSchema } from '@url-shortener/shared';
import { insertAnonymousSession, insertUrl } from './helpers/factories';
import { createTestClient } from './helpers/test-app';
import { createTestDatabase } from './helpers/test-database';

const testDatabase = await createTestDatabase();
const { db } = testDatabase;
const client = createTestClient(db);

beforeEach(async () => {
  await testDatabase.resetData();
});
afterAll(async () => {
  await testDatabase.close();
});

async function insertGuestUrl(values: Parameters<typeof insertUrl>[1] = {}) {
  const session = await insertAnonymousSession(db);
  return insertUrl(db, { ownerAnonymousSessionId: session.id, ...values });
}

describe('GET /:code', () => {
  it('redirects an active link with a non-cacheable 302', async () => {
    await insertGuestUrl({ shortCode: 'abc1234', originalUrl: 'https://example.com/target?a=1' });

    const response = await client.request('/abc1234', { redirect: 'manual' });

    expect(response.status).toBe(302);
    expect(response.headers.get('Location')).toBe('https://example.com/target?a=1');
    expect(response.headers.get('Cache-Control')).toBe('no-store');
    expect(response.headers.get('Set-Cookie')).toBeNull();
  });

  it('redirects a link whose expiry is still in the future', async () => {
    await insertGuestUrl({
      shortCode: 'future1',
      expiresAt: new Date(Date.now() + 3_600_000),
    });

    expect((await client.request('/future1')).status).toBe(302);
  });

  it('returns 404 for an unknown code', async () => {
    const response = await client.request('/nope123');

    expect(response.status).toBe(404);
    expect(apiErrorSchema.parse(await response.json()).error.code).toBe('URL_NOT_FOUND');
  });

  it('returns 404 for a disabled link, indistinguishable from a missing one', async () => {
    await insertGuestUrl({ shortCode: 'off1234', isActive: false });

    const response = await client.request('/off1234');

    expect(response.status).toBe(404);
    expect(apiErrorSchema.parse(await response.json()).error.code).toBe('URL_NOT_FOUND');
  });

  it('returns 410 for an expired link', async () => {
    await insertGuestUrl({ shortCode: 'old1234', expiresAt: new Date(Date.now() - 1000) });

    const response = await client.request('/old1234');

    expect(response.status).toBe(410);
    expect(apiErrorSchema.parse(await response.json()).error.code).toBe('URL_EXPIRED');
  });

  it('returns 404 without querying for a code longer than any valid code', async () => {
    const response = await client.request(`/${'a'.repeat(100)}`);

    expect(response.status).toBe(404);
  });

  it('is case sensitive', async () => {
    await insertGuestUrl({ shortCode: 'AbCd123' });

    expect((await client.request('/abcd123')).status).toBe(404);
    expect((await client.request('/AbCd123')).status).toBe(302);
  });

  it('does not shadow API routes', async () => {
    const response = await client.request('/api/v1/health');

    expect(response.status).toBe(200);
  });
});
