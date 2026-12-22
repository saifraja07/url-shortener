import { ERROR_CODES } from '@url-shortener/shared';
import { ApiRequestError } from '../services/api-client';
import { getApiErrorMessage } from './api-error-message';
import { fieldErrorsFromApiDetails, type FieldErrors } from './form-errors';

export interface ApiFailure {
  fieldErrors: FieldErrors;
  /** Shown for the whole form when the failure cannot be pinned to a field. */
  formError: string | null;
}

/** Decides whether a failed request belongs on specific fields or on the whole form. */
export function describeApiFailure(error: unknown): ApiFailure {
  if (error instanceof ApiRequestError && error.code === ERROR_CODES.VALIDATION_FAILED) {
    const fieldErrors = fieldErrorsFromApiDetails(error.details);
    if (Object.keys(fieldErrors).length > 0) return { fieldErrors, formError: null };
  }
  return { fieldErrors: {}, formError: getApiErrorMessage(error) };
}
