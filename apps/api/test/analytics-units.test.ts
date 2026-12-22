import { describe, expect, it } from 'vitest';
import { classifyUserAgent } from '../src/lib/user-agent-classifier';
import { buildClickEvent } from '../src/modules/analytics/click-event';
import { lastDaysUtc, startOfUtcDay, utcDateString } from '../src/modules/analytics/date-range';
import { normalizeReferrer } from '../src/modules/analytics/referrer-normalizer';
import { readCfCountry } from '../src/modules/analytics/request-country';
import { USER_AGENTS } from './helpers/user-agents';

describe('classifyUserAgent', () => {
  it.each([
    ['chromeWindows', 'desktop', 'Chrome', 'Windows'],
    ['chromeMac', 'desktop', 'Chrome', 'macOS'],
    ['firefoxLinux', 'desktop', 'Firefox', 'Linux'],
    ['edgeWindows', 'desktop', 'Microsoft Edge', 'Windows'],
    ['androidChrome', 'mobile', 'Chrome', 'Android'],
    ['iphoneSafari', 'mobile', 'Safari', 'iOS'],
    ['ipadSafari', 'tablet', 'Safari', 'iOS'],
  ] as const)('classifies %s', (name, deviceCategory, browser, operatingSystem) => {
    expect(classifyUserAgent(USER_AGENTS[name])).toEqual({
      deviceCategory,
      browser,
      operatingSystem,
    });
  });

  it.each(['googlebot', 'slackLinkPreview', 'facebookPreview', 'twitterPreview', 'curl'] as const)(
    'treats %s as a bot',
    (name) => {
      expect(classifyUserAgent(USER_AGENTS[name]).deviceCategory).toBe('bot');
    },
  );

  it.each([undefined, '', '   '])('treats a missing User-Agent (%j) as a bot', (userAgent) => {
    expect(classifyUserAgent(userAgent).deviceCategory).toBe('bot');
  });

  it('falls back to unknown for browsers on platforms it cannot place', () => {
    const smartTv =
      'Mozilla/5.0 (SMART-TV; Linux; Tizen 6.0) AppleWebKit/537.36 (KHTML, like Gecko) 76.0.3809.146/6.0 TV Safari/537.36';

    expect(classifyUserAgent(smartTv).deviceCategory).toBe('unknown');
  });

  it('bounds label length so a hostile User-Agent cannot bloat the database', () => {
    const result = classifyUserAgent(`Mozilla/5.0 (X11; Linux x86_64) ${'A'.repeat(500)}/1.0`);

    expect((result.browser ?? '').length).toBeLessThanOrEqual(64);
  });
});

describe('normalizeReferrer', () => {
  const own = ['sho.rt', 'app.example.com'];

  it.each([
    ['https://www.Twitter.com/someone/status/123?utm_source=x#frag', 'twitter.com'],
    ['http://news.ycombinator.com/item?id=1', 'news.ycombinator.com'],
    ['https://t.co/AbCdEf', 't.co'],
  ])('reduces %s to its host', (referer, expected) => {
    expect(normalizeReferrer(referer, own)).toBe(expected);
  });

  it('never keeps paths, queries or credentials', () => {
    const result = normalizeReferrer('https://user:secret@example.com/reset?token=abc', own);

    expect(result).toBe('example.com');
  });

  it.each([
    undefined,
    '',
    'not a url',
    'android-app://com.twitter.android/',
    'ftp://example.com/file',
    'javascript:alert(1)',
  ])('treats %j as direct traffic', (referer) => {
    expect(normalizeReferrer(referer, own)).toBeNull();
  });

  it('treats this service’s own hosts as direct, ignoring a www prefix', () => {
    expect(normalizeReferrer('https://sho.rt/abc1234', own)).toBeNull();
    expect(normalizeReferrer('https://www.app.example.com/dashboard', own)).toBeNull();
  });
});

describe('buildClickEvent', () => {
  const base = {
    urlId: '00000000-0000-4000-8000-000000000001',
    ownHosts: ['sho.rt'],
    now: new Date('2026-12-04T10:00:00Z'),
  };

  it('keeps only coarse, non-identifying attributes', () => {
    const event = buildClickEvent({
      ...base,
      userAgent: USER_AGENTS.iphoneSafari,
      referer: 'https://www.reddit.com/r/links/comments/abc?secret=1',
      country: 'DE',
    });

    expect(event).toEqual({
      urlId: base.urlId,
      clickedAt: base.now,
      referrer: 'reddit.com',
      deviceCategory: 'mobile',
      browser: 'Safari',
      operatingSystem: 'iOS',
      countryCode: 'DE',
    });
    // Nothing resembling an IP address, a full URL or the raw User-Agent is retained.
    expect(JSON.stringify(event)).not.toMatch(/Mozilla|secret|comments/);
  });

  it('returns null for bots so they are never counted', () => {
    const event = buildClickEvent({
      ...base,
      userAgent: USER_AGENTS.googlebot,
      referer: undefined,
      country: 'US',
    });

    expect(event).toBeNull();
  });

  it.each([undefined, 'XX', 'T1', 'de', 'DEU', ''])('stores no country for %j', (country) => {
    const event = buildClickEvent({
      ...base,
      userAgent: USER_AGENTS.chromeMac,
      referer: undefined,
      country,
    });

    expect(event?.countryCode).toBeNull();
  });
});

describe('date ranges', () => {
  it('returns the last N UTC days ending today, oldest first', () => {
    expect(lastDaysUtc(4, new Date('2027-01-02T05:00:00Z'))).toEqual([
      '2026-12-30',
      '2026-12-31',
      '2027-01-01',
      '2027-01-02',
    ]);
  });

  it('includes a leap day', () => {
    expect(lastDaysUtc(3, new Date('2028-03-01T23:59:59Z'))).toEqual([
      '2028-02-28',
      '2028-02-29',
      '2028-03-01',
    ]);
  });

  it('uses UTC, not the machine time zone, at the day boundary', () => {
    expect(lastDaysUtc(1, new Date('2026-12-04T23:59:59.999Z'))).toEqual(['2026-12-04']);
    expect(lastDaysUtc(1, new Date('2026-12-05T00:00:00.000Z'))).toEqual(['2026-12-05']);
  });

  it('converts between instants and UTC days', () => {
    expect(utcDateString(new Date('2026-12-04T23:59:59.999Z'))).toBe('2026-12-04');
    expect(startOfUtcDay('2026-12-04').toISOString()).toBe('2026-12-04T00:00:00.000Z');
  });
});

describe('readCfCountry', () => {
  it('reads Cloudflare’s country and tolerates its absence', () => {
    const withCf = new Request('https://sho.rt/x');
    Object.defineProperty(withCf, 'cf', { value: { country: 'FR' } });

    expect(readCfCountry(withCf)).toBe('FR');
    expect(readCfCountry(new Request('https://sho.rt/x'))).toBeUndefined();
  });

  it('ignores a malformed cf object', () => {
    const odd = new Request('https://sho.rt/x');
    Object.defineProperty(odd, 'cf', { value: { country: 42 } });

    expect(readCfCountry(odd)).toBeUndefined();
  });
});
