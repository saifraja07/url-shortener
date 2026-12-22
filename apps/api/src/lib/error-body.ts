import type { ApiError } from '@url-shortener/shared';

/** The single place that builds the standard error envelope. */
export function createErrorBody(
  code: string,
  message: string,
  details?: ApiError['error']['details'],
): ApiError {
  return { error: { code, message, ...(details && { details }) } };
}
