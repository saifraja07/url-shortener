import type { Context } from 'hono';
import { ERROR_CODES } from '@url-shortener/shared';
import { z } from 'zod';
import type { AppEnv } from '../../app-env';
import { AppError } from '../../lib/app-error';

const urlIdSchema = z.uuid();

/** A malformed id can never exist, so it gets the same 404 as an unknown one. */
export function parseUrlId(c: Context<AppEnv>): string {
  const parsed = urlIdSchema.safeParse(c.req.param('id'));
  if (!parsed.success) {
    throw new AppError(ERROR_CODES.URL_NOT_FOUND, 'This link does not exist.', 404);
  }
  return parsed.data;
}
