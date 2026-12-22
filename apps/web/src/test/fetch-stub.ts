import { vi } from 'vitest';

export interface StubbedRequest {
  url: string;
  method: string;
  body: unknown;
  credentials: RequestCredentials | undefined;
}

type RequestHandler = (request: StubbedRequest) => Response | Promise<Response>;

export function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

export function errorResponse(status: number, code: string, message: string, details?: unknown) {
  return jsonResponse(
    { error: { code, message, ...(details !== undefined && { details }) } },
    status,
  );
}

function resolveUrl(input: RequestInfo | URL): string {
  if (typeof input === 'string') return input;
  return input instanceof URL ? input.href : input.url;
}

/** Replaces global fetch with a handler and records every request for assertions. */
export function stubFetch(handler: RequestHandler) {
  const requests: StubbedRequest[] = [];
  const fetchMock = vi.fn((input: RequestInfo | URL, init?: RequestInit) => {
    const request: StubbedRequest = {
      url: resolveUrl(input),
      method: init?.method ?? 'GET',
      body: typeof init?.body === 'string' ? (JSON.parse(init.body) as unknown) : undefined,
      credentials: init?.credentials,
    };
    requests.push(request);
    return Promise.resolve(handler(request));
  });
  vi.stubGlobal('fetch', fetchMock);
  return { requests, fetchMock };
}
