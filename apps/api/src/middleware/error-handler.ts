import type { ErrorHandler, NotFoundHandler } from 'hono';
import { HTTPException } from 'hono/http-exception';
import { ERROR_CODES } from '@url-shortener/shared';
import type { AppEnv } from '../app-env';
import { AppError } from '../lib/app-error';
import { createErrorBody } from '../lib/error-body';

export const handleError: ErrorHandler<AppEnv> = (error, c) => {
  if (error instanceof AppError) {
    return c.json(createErrorBody(error.code, error.message, error.details), error.status);
  }

  if (error instanceof HTTPException) {
    return c.json(
      createErrorBody(ERROR_CODES.VALIDATION_FAILED, error.message),
      error.status as 400,
    );
  }

  // Log full details server-side only; never leak internals to the client.
  console.error('Unhandled error', error);
  return c.json(createErrorBody(ERROR_CODES.INTERNAL_ERROR, 'Something went wrong.'), 500);
};

export const handleNotFound: NotFoundHandler<AppEnv> = (c) =>
  c.json(createErrorBody(ERROR_CODES.NOT_FOUND, 'Resource not found.'), 404);
