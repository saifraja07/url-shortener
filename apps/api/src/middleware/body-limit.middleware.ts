import { bodyLimit } from 'hono/body-limit';
import { ERROR_CODES } from '@url-shortener/shared';
import { MAX_REQUEST_BODY_BYTES } from '../config/rate-limit.config';
import { createErrorBody } from '../lib/error-body';

export const requestBodyLimit = bodyLimit({
  maxSize: MAX_REQUEST_BODY_BYTES,
  onError: (c) =>
    c.json(createErrorBody(ERROR_CODES.PAYLOAD_TOO_LARGE, 'Request body is too large.'), 413),
});
