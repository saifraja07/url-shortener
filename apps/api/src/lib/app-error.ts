import type { ApiError, ErrorCode } from '@url-shortener/shared';
import type { ContentfulStatusCode } from 'hono/utils/http-status';

export type ErrorDetails = NonNullable<ApiError['error']['details']>;

export class AppError extends Error {
  constructor(
    readonly code: ErrorCode,
    message: string,
    readonly status: ContentfulStatusCode,
    readonly details?: ErrorDetails,
  ) {
    super(message);
    this.name = 'AppError';
  }
}
