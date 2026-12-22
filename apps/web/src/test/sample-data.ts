import type { SessionResource, UrlAnalytics, UrlResource } from '@url-shortener/shared';

export function sampleUrl(overrides: Partial<UrlResource> = {}): UrlResource {
  return {
    id: '5f1c2b9e-6a4d-4c58-9a3e-0d7f6a1b2c3d',
    shortCode: 'abc1234',
    shortUrl: 'https://sho.rt/abc1234',
    originalUrl: 'https://example.com/some/long/path',
    isActive: true,
    status: 'active',
    clickCount: 0,
    expiresAt: null,
    createdAt: '2026-12-01T10:00:00.000Z',
    ...overrides,
  };
}

let sequence = 0;

/** A link with its own id and short code, for tests that need several distinct links. */
export function uniqueUrl(shortCode: string, overrides: Partial<UrlResource> = {}): UrlResource {
  sequence += 1;
  return sampleUrl({
    id: `00000000-0000-4000-8000-${String(sequence).padStart(12, '0')}`,
    shortCode,
    shortUrl: `https://sho.rt/${shortCode}`,
    originalUrl: `https://example.com/${shortCode}`,
    ...overrides,
  });
}

export function listBody(items: UrlResource[]) {
  return {
    data: items,
    pagination: {
      page: 1,
      pageSize: 5,
      totalItems: items.length,
      totalPages: items.length > 0 ? 1 : 0,
    },
  };
}

/** Analytics for the last `days` days ending 2026-12-04, with a little traffic on the last two. */
export function sampleAnalytics(days = 30, overrides: Partial<UrlAnalytics> = {}): UrlAnalytics {
  const end = Date.UTC(2026, 11, 4);
  const daily = Array.from({ length: days }, (_, index) => ({
    date: new Date(end - (days - 1 - index) * 86_400_000).toISOString().slice(0, 10),
    clicks: index === days - 1 ? 3 : index === days - 2 ? 1 : 0,
  }));

  return {
    totalClicks: 12,
    range: { days, from: daily[0]?.date ?? '', to: daily.at(-1)?.date ?? '' },
    clicksInRange: 4,
    daily,
    devices: [
      { label: 'desktop', clicks: 3 },
      { label: 'mobile', clicks: 1 },
    ],
    browsers: [{ label: 'Chrome', clicks: 4 }],
    operatingSystems: [{ label: 'macOS', clicks: 4 }],
    referrers: [
      { label: 'twitter.com', clicks: 3 },
      { label: null, clicks: 1 },
    ],
    countries: [
      { label: 'DE', clicks: 3 },
      { label: null, clicks: 1 },
    ],
    ...overrides,
  };
}

let sessionSequence = 0;

export function sampleSession(overrides: Partial<SessionResource> = {}): SessionResource {
  sessionSequence += 1;
  return {
    id: `11111111-0000-4000-8000-${String(sessionSequence).padStart(12, '0')}`,
    deviceLabel: 'Chrome on macOS',
    createdAt: '2026-12-01T10:00:00.000Z',
    lastUsedAt: '2026-12-04T09:30:00.000Z',
    expiresAt: '2026-12-15T10:00:00.000Z',
    isCurrent: false,
    ...overrides,
  };
}
