import { createUrlResponseSchema } from '@url-shortener/shared';
import { extractCookie, jsonRequest, type createTestClient } from './test-app';

type TestClient = ReturnType<typeof createTestClient>;

export const PASSWORD = 'correct-horse-battery';

export function cookieHeader(...cookies: (string | undefined)[]): Record<string, string> {
  const present = cookies.filter((cookie): cookie is string => cookie !== undefined);
  return present.length > 0 ? { Cookie: present.join('; ') } : {};
}

export function registerRequest(
  client: TestClient,
  body: Record<string, unknown>,
  ...cookies: (string | undefined)[]
) {
  return client.request(
    '/api/v1/auth/register',
    jsonRequest('POST', body, cookieHeader(...cookies)),
  );
}

export function loginRequest(
  client: TestClient,
  body: Record<string, unknown>,
  ...cookies: (string | undefined)[]
) {
  return client.request('/api/v1/auth/login', jsonRequest('POST', body, cookieHeader(...cookies)));
}

export async function registerAndGetSession(client: TestClient, email: string) {
  const response = await registerRequest(client, { email, password: PASSWORD });
  const cookie = extractCookie(response, 'session');
  if (!cookie) throw new Error('Expected a session cookie');
  return { response, cookie };
}

/** Creates `count` links as a brand-new guest and returns the guest cookie and short codes. */
export async function createGuestLinks(client: TestClient, count: number) {
  let guestCookie: string | undefined;
  const shortCodes: string[] = [];

  for (let index = 0; index < count; index += 1) {
    const response = await client.request(
      '/api/v1/urls',
      jsonRequest(
        'POST',
        { originalUrl: `https://example.com/page-${String(index)}` },
        cookieHeader(guestCookie),
      ),
    );
    guestCookie ??= extractCookie(response, 'guest_session');
    shortCodes.push(createUrlResponseSchema.parse(await response.json()).data.shortCode);
  }

  if (!guestCookie) throw new Error('Expected a guest cookie');
  return { guestCookie, shortCodes };
}

export function isCookieCleared(response: Response, name: string): boolean {
  const header = response.headers.getSetCookie().find((value) => value.startsWith(`${name}=`));
  return header !== undefined && /Max-Age=0/i.test(header);
}
