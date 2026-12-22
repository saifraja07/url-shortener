import { API_VERSION_PREFIX, apiErrorSchema, type ApiError } from '@url-shortener/shared';
import type { z } from 'zod';

export const NETWORK_ERROR_CODE = 'NETWORK_ERROR';
const UNKNOWN_ERROR_CODE = 'UNKNOWN_ERROR';

export class ApiRequestError extends Error {
  constructor(
    readonly code: string,
    message: string,
    readonly status: number,
    readonly details?: ApiError['error']['details'],
  ) {
    super(message);
    this.name = 'ApiRequestError';
  }
}

interface ApiRequestOptions<Schema extends z.ZodType> {
  method: 'GET' | 'POST' | 'PATCH' | 'DELETE';
  path: string;
  schema: Schema;
  body?: unknown;
}

function buildRequestInit(method: string, body: unknown): RequestInit {
  const init: RequestInit = {
    method,
    // The API authenticates guests with an HttpOnly cookie.
    credentials: 'include',
    headers: {
      Accept: 'application/json',
      ...(body !== undefined && { 'Content-Type': 'application/json' }),
    },
  };
  if (body !== undefined) init.body = JSON.stringify(body);
  return init;
}

/** Calls the API and validates the success body against the given shared schema. */
export async function apiRequest<Schema extends z.ZodType>(
  options: ApiRequestOptions<Schema>,
): Promise<z.output<Schema>> {
  const response = await fetch(
    `${API_VERSION_PREFIX}${options.path}`,
    buildRequestInit(options.method, options.body),
  ).catch(() => {
    throw new ApiRequestError(NETWORK_ERROR_CODE, 'Could not reach the server.', 0);
  });

  const payload: unknown = await response.json().catch(() => null);

  if (!response.ok) {
    const parsedError = apiErrorSchema.safeParse(payload);
    if (parsedError.success) {
      const { code, message, details } = parsedError.data.error;
      throw new ApiRequestError(code, message, response.status, details);
    }
    throw new ApiRequestError(UNKNOWN_ERROR_CODE, 'Unexpected error.', response.status);
  }

  return options.schema.parse(payload);
}
