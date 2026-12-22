import { ERROR_CODES } from '@url-shortener/shared';
import { describeApiFailure, type ApiFailure } from '../../../lib/api-failure';
import { getApiErrorMessage } from '../../../lib/api-error-message';
import { ApiRequestError } from '../../../services/api-client';

/** Like describeApiFailure, plus the one failure that belongs on the email field. */
export function describeAuthFailure(error: unknown): ApiFailure {
  if (error instanceof ApiRequestError && error.code === ERROR_CODES.EMAIL_ALREADY_REGISTERED) {
    return { fieldErrors: { email: getApiErrorMessage(error) }, formError: null };
  }
  return describeApiFailure(error);
}
