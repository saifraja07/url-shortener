import Bowser from 'bowser';
import { isbot } from 'isbot';
import {
  DEFAULT_DEVICE_LABEL,
  DEVICE_LABEL_MAX_LENGTH,
  type DeviceCategory,
} from '@url-shortener/shared';

export interface ClickClassification {
  deviceCategory: DeviceCategory;
  browser: string | null;
  operatingSystem: string | null;
}

const MAX_LABEL_LENGTH = 64;

const DEVICE_BY_PLATFORM: Record<string, DeviceCategory | undefined> = {
  desktop: 'desktop',
  mobile: 'mobile',
  tablet: 'tablet',
};

function cleanLabel(value: string | undefined): string | null {
  const trimmed = value?.trim();
  return trimmed ? trimmed.slice(0, MAX_LABEL_LENGTH) : null;
}

/**
 * Classifies a User-Agent. Crawlers, link-preview fetchers and requests with no User-Agent at
 * all are reported as 'bot': they are not people clicking, so callers do not count them.
 */
export function classifyUserAgent(userAgent: string | undefined): ClickClassification {
  if (userAgent === undefined || userAgent.trim() === '' || isbot(userAgent)) {
    return { deviceCategory: 'bot', browser: null, operatingSystem: null };
  }

  const { browser, os, platform } = Bowser.parse(userAgent);
  const device = platform.type === undefined ? undefined : DEVICE_BY_PLATFORM[platform.type];
  return {
    deviceCategory: device ?? 'unknown',
    browser: cleanLabel(browser.name),
    operatingSystem: cleanLabel(os.name),
  };
}

/** "Chrome on macOS", "Safari", "macOS" or the default when nothing is recognised. */
export function describeDevice(userAgent: string | undefined): string {
  const { browser, operatingSystem } = classifyUserAgent(userAgent);
  const parts =
    browser !== null && operatingSystem !== null
      ? `${browser} on ${operatingSystem}`
      : (browser ?? operatingSystem);
  return (parts ?? DEFAULT_DEVICE_LABEL).slice(0, DEVICE_LABEL_MAX_LENGTH);
}
