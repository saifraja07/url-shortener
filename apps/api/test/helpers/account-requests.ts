import { eq } from 'drizzle-orm';
import { users } from '../../src/db/schema';
import { PASSWORD, cookieHeader } from './auth-requests';
import { extractCookie, jsonRequest, type createTestClient } from './test-app';
import type { TestDatabase } from './test-database';

type TestClient = ReturnType<typeof createTestClient>;

export { PASSWORD };
export const NEW_PASSWORD = 'a-brand-new-passphrase';

export async function signUp(
  client: TestClient,
  db: TestDatabase,
  email: string,
  userAgent?: string,
) {
  const response = await client.request(
    '/api/v1/auth/register',
    jsonRequest(
      'POST',
      { email, password: PASSWORD },
      userAgent ? { 'User-Agent': userAgent } : {},
    ),
  );
  const cookie = extractCookie(response, 'session');
  const [user] = await db.select().from(users).where(eq(users.email, email));
  if (!cookie || !user) throw new Error('Expected sign-up to succeed');
  return { cookie, userId: user.id };
}

export async function signIn(
  client: TestClient,
  email: string,
  password = PASSWORD,
  userAgent?: string,
) {
  const response = await client.request(
    '/api/v1/auth/login',
    jsonRequest('POST', { email, password }, userAgent ? { 'User-Agent': userAgent } : {}),
  );
  return { response, cookie: extractCookie(response, 'session') };
}

export function authed(
  client: TestClient,
  method: string,
  path: string,
  cookie: string | undefined,
  body?: unknown,
) {
  return client.request(path, jsonRequest(method, body ?? {}, cookieHeader(cookie)));
}

export function whoAmI(client: TestClient, cookie: string | undefined) {
  return client.request('/api/v1/auth/me', { headers: cookieHeader(cookie) });
}
