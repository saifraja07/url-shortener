import { ERROR_CODES } from '@url-shortener/shared';
import { ApiRequestError, NETWORK_ERROR_CODE } from '../services/api-client';

const GENERIC_MESSAGE = 'Something went wrong. Please try again.';

/** Turns an API failure into a short, user-facing sentence. */
export function getApiErrorMessage(error: unknown): string {
  if (!(error instanceof ApiRequestError)) return GENERIC_MESSAGE;

  switch (error.code) {
    case NETWORK_ERROR_CODE:
      return "Can't reach the server. Check your connection and try again.";
    case ERROR_CODES.RATE_LIMITED:
      return "You're going a bit fast. Please wait a minute and try again.";
    case ERROR_CODES.INVALID_CREDENTIALS:
      return 'Incorrect email or password.';
    case ERROR_CODES.EMAIL_ALREADY_REGISTERED:
      return 'An account with this email already exists.';
    case ERROR_CODES.VALIDATION_FAILED:
      return error.details?.[0]?.message ?? 'Please check the URL and try again.';
    default:
      return GENERIC_MESSAGE;
  }
}
