import { afterEach, describe, expect, it, vi } from 'vitest';
import { ApiRequestError, NETWORK_ERROR_CODE } from './api-client';
import { createShortUrl, fetchUrls } from './urls.service';
import { errorResponse, jsonResponse, stubFetch } from '../test/fetch-stub';
import { listBody, sampleUrl } from '../test/sample-data';

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('createShortUrl', () => {
  it('posts JSON with credentials and parses the response', async () => {
    const { requests } = stubFetch(() => jsonResponse({ data: sampleUrl() }, 201));

    const result = await createShortUrl({ originalUrl: 'https://example.com/some/long/path' });

    expect(result.data.shortCode).toBe('abc1234');
    expect(requests[0]).toMatchObject({
      url: '/api/v1/urls',
      method: 'POST',
      credentials: 'include',
      body: { originalUrl: 'https://example.com/some/long/path' },
    });
  });

  it('throws a typed error carrying the API code and details', async () => {
    stubFetch(() =>
      errorResponse(400, 'VALIDATION_FAILED', 'Request validation failed.', [
        { path: 'originalUrl', message: 'Enter a valid http:// or https:// URL' },
      ]),
    );

    const failure = await createShortUrl({ originalUrl: 'x' }).catch((error: unknown) => error);

    expect(failure).toBeInstanceOf(ApiRequestError);
    expect(failure).toMatchObject({ code: 'VALIDATION_FAILED', status: 400 });
  });

  it('maps a network failure to a typed error', async () => {
    vi.stubGlobal('fetch', () => Promise.reject(new TypeError('Failed to fetch')));

    const failure = await createShortUrl({ originalUrl: 'https://example.com' }).catch(
      (error: unknown) => error,
    );

    expect(failure).toMatchObject({ code: NETWORK_ERROR_CODE, status: 0 });
  });

  it('rejects a success response that does not match the shared schema', async () => {
    stubFetch(() => jsonResponse({ data: { nonsense: true } }, 201));

    await expect(createShortUrl({ originalUrl: 'https://example.com' })).rejects.toThrow();
  });
});

describe('fetchUrls', () => {
  it('requests the page and returns parsed items', async () => {
    const { requests } = stubFetch(() => jsonResponse(listBody([sampleUrl()])));

    const result = await fetchUrls({ page: 2, pageSize: 5 });

    expect(result.data).toHaveLength(1);
    expect(requests[0]?.url).toBe('/api/v1/urls?page=2&pageSize=5');
  });

  it('treats a missing guest session as an empty list, not an error', async () => {
    stubFetch(() =>
      errorResponse(401, 'GUEST_SESSION_REQUIRED', 'A valid guest session is required.'),
    );

    const result = await fetchUrls();

    expect(result.data).toEqual([]);
    expect(result.pagination.totalItems).toBe(0);
  });

  it('still surfaces other failures', async () => {
    stubFetch(() => errorResponse(500, 'INTERNAL_ERROR', 'Something went wrong.'));

    await expect(fetchUrls()).rejects.toMatchObject({ code: 'INTERNAL_ERROR' });
  });
});
