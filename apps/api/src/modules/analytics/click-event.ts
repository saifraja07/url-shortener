import type { DeviceCategory } from '@url-shortener/shared';
import { classifyUserAgent } from '../../lib/user-agent-classifier';
import { normalizeReferrer } from './referrer-normalizer';

export interface ClickEvent {
  urlId: string;
  clickedAt: Date;
  referrer: string | null;
  deviceCategory: DeviceCategory;
  browser: string | null;
  operatingSystem: string | null;
  countryCode: string | null;
}

export interface ClickRequestInfo {
  urlId: string;
  userAgent: string | undefined;
  referer: string | undefined;
  /** Cloudflare's own geolocation (request.cf.country). The client IP is never read. */
  country: string | undefined;
  ownHosts: readonly string[];
  now?: Date;
}

/** Cloudflare reports "XX" for unknown and "T1" for Tor; neither is a usable country. */
function sanitizeCountry(country: string | undefined): string | null {
  return country !== undefined && /^[A-Z]{2}$/.test(country) && country !== 'XX' ? country : null;
}

/**
 * Turns request details into the event to store, or null when the request should not count
 * (bots and crawlers). Nothing identifying is kept: no IP, no full referrer URL, no raw
 * User-Agent.
 */
export function buildClickEvent(info: ClickRequestInfo): ClickEvent | null {
  const classification = classifyUserAgent(info.userAgent);
  if (classification.deviceCategory === 'bot') return null;

  return {
    urlId: info.urlId,
    clickedAt: info.now ?? new Date(),
    referrer: normalizeReferrer(info.referer, info.ownHosts),
    deviceCategory: classification.deviceCategory,
    browser: classification.browser,
    operatingSystem: classification.operatingSystem,
    countryCode: sanitizeCountry(info.country),
  };
}
