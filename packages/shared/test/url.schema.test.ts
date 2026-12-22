import { describe, expect, it } from 'vitest';
import { MAX_URL_LENGTH } from '../src/constants/url.constants';
import { isReservedShortCode } from '../src/constants/reserved-short-codes.constants';
import {
  createUrlSchema,
  isHttpUrl,
  updateUrlSchema,
  urlListQuerySchema,
} from '../src/schemas/url.schema';
import { paginationQuerySchema } from '../src/schemas/pagination.schema';

describe('isHttpUrl', () => {
  it.each(['http://example.com', 'https://example.com/a?b=c#d', 'https://sub.example.com:8080/x'])(
    'accepts %s',
    (value) => {
      expect(isHttpUrl(value)).toBe(true);
    },
  );

  it.each([
    'javascript:alert(1)',
    'data:text/html,hi',
    'ftp://example.com',
    'file:///etc/passwd',
    'example.com',
    '//example.com',
    'https://user:pass@example.com',
    'https://',
    '',
  ])('rejects %j', (value) => {
    expect(isHttpUrl(value)).toBe(false);
  });
});

describe('createUrlSchema', () => {
  it('trims whitespace around the URL', () => {
    const parsed = createUrlSchema.parse({ originalUrl: '  https://example.com  ' });
    expect(parsed.originalUrl).toBe('https://example.com');
  });

  it('rejects URLs over the maximum length', () => {
    const result = createUrlSchema.safeParse({
      originalUrl: `https://example.com/${'a'.repeat(MAX_URL_LENGTH)}`,
    });
    expect(result.success).toBe(false);
  });

  it('rejects an expiry in the past', () => {
    const result = createUrlSchema.safeParse({
      originalUrl: 'https://example.com',
      expiresAt: '2000-01-01T00:00:00Z',
    });
    expect(result.success).toBe(false);
  });

  it('accepts a future expiry', () => {
    const expiresAt = new Date(Date.now() + 3_600_000).toISOString();
    expect(
      createUrlSchema.safeParse({ originalUrl: 'https://example.com', expiresAt }).success,
    ).toBe(true);
  });
});

describe('paginationQuerySchema', () => {
  it('applies defaults', () => {
    expect(paginationQuerySchema.parse({})).toEqual({ page: 1, pageSize: 20 });
  });

  it.each([{ page: '0' }, { pageSize: '101' }, { page: 'abc' }])('rejects %j', (query) => {
    expect(paginationQuerySchema.safeParse(query).success).toBe(false);
  });
});

describe('isReservedShortCode', () => {
  it('matches case-insensitively', () => {
    expect(isReservedShortCode('API')).toBe(true);
    expect(isReservedShortCode('abc1234')).toBe(false);
  });
});

describe('updateUrlSchema', () => {
  it('accepts a single field', () => {
    expect(updateUrlSchema.safeParse({ isActive: false }).success).toBe(true);
  });

  it('allows null to remove an expiry but rejects a past or malformed one', () => {
    expect(updateUrlSchema.safeParse({ expiresAt: null }).success).toBe(true);
    expect(updateUrlSchema.safeParse({ expiresAt: '2000-01-01T00:00:00Z' }).success).toBe(false);
    expect(updateUrlSchema.safeParse({ expiresAt: 'tomorrow' }).success).toBe(false);
  });

  it.each([{}, { unknownField: true }, { originalUrl: undefined }])(
    'rejects an update that changes nothing: %j',
    (body) => {
      expect(updateUrlSchema.safeParse(body).success).toBe(false);
    },
  );

  it('applies the same destination rules as creation', () => {
    expect(updateUrlSchema.safeParse({ originalUrl: 'javascript:alert(1)' }).success).toBe(false);
    expect(updateUrlSchema.parse({ originalUrl: ' https://example.com ' }).originalUrl).toBe(
      'https://example.com',
    );
  });

  it('does not let the short code be changed', () => {
    expect(updateUrlSchema.parse({ isActive: true, shortCode: 'hijack1' })).toEqual({
      isActive: true,
    });
  });
});

describe('urlListQuerySchema', () => {
  it('applies defaults', () => {
    expect(urlListQuerySchema.parse({})).toEqual({
      page: 1,
      pageSize: 20,
      sortBy: 'createdAt',
      sortOrder: 'desc',
    });
  });

  it('treats a blank search as no search and trims it', () => {
    expect(urlListQuerySchema.parse({ q: '   ' }).q).toBeUndefined();
    expect(urlListQuerySchema.parse({ q: '  docs ' }).q).toBe('docs');
  });

  it.each([
    { status: 'archived' },
    { sortBy: 'password' },
    { sortOrder: 'sideways' },
    { q: 'a'.repeat(101) },
  ])('rejects %j', (query) => {
    expect(urlListQuerySchema.safeParse(query).success).toBe(false);
  });
});
