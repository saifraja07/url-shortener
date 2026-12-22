import { ERROR_CODES, SHORT_CODE_PATTERN } from '@url-shortener/shared';
import type { Database } from '../../db/client';
import { AppError } from '../../lib/app-error';
import { getUrlStatus } from '../urls/url-status';
import { findUrlByShortCode } from '../urls/urls.repository';

function urlNotFound(): AppError {
  return new AppError(ERROR_CODES.URL_NOT_FOUND, 'This link does not exist.', 404);
}

/** Resolves a short code to its destination, enforcing existence, active status and expiry. */
export interface RedirectTarget {
  urlId: string;
  destination: string;
}

export async function resolveRedirectTarget(
  db: Database,
  shortCode: string,
  now = new Date(),
): Promise<RedirectTarget> {
  if (!SHORT_CODE_PATTERN.test(shortCode)) throw urlNotFound();

  const url = await findUrlByShortCode(db, shortCode);
  if (!url) throw urlNotFound();

  const status = getUrlStatus(url, now);
  // Disabled links are indistinguishable from missing ones, so owners' choices are not leaked.
  if (status === 'disabled') throw urlNotFound();
  if (status === 'expired')
    throw new AppError(ERROR_CODES.URL_EXPIRED, 'This link has expired.', 410);

  return { urlId: url.id, destination: url.originalUrl };
}
