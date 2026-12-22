import { eq } from 'drizzle-orm';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { apiErrorSchema, buildQrPath } from '@url-shortener/shared';
import { urls, users } from '../src/db/schema';
import { cookieHeader, createGuestLinks, registerAndGetSession } from './helpers/auth-requests';
import { insertAnonymousSession, insertUrl } from './helpers/factories';
import { decodePng, decodeSvg, parseSvgGrid, readPng } from './helpers/qr-decode';
import { TEST_SHORT_URL_BASE, createTestClient, jsonRequest } from './helpers/test-app';
import { createTestDatabase } from './helpers/test-database';

const testDatabase = await createTestDatabase();
const { db } = testDatabase;
const client = createTestClient(db);

beforeEach(async () => {
  await testDatabase.resetData();
});
afterAll(async () => {
  await testDatabase.close();
});

const NO_SUCH_ID = '00000000-0000-4000-8000-000000000000';

async function signUp(email: string) {
  const { cookie } = await registerAndGetSession(client, email);
  const [user] = await db.select().from(users).where(eq(users.email, email));
  if (!user) throw new Error('Expected the user to exist');
  return { cookie, userId: user.id };
}

async function userWithLink(shortCode = 'qr00001') {
  const { cookie, userId } = await signUp('ada@example.com');
  const url = await insertUrl(db, { ownerUserId: userId, shortCode });
  return { cookie, userId, url };
}

function fetchQr(path: string, cookie?: string) {
  return client.request(path, { headers: cookieHeader(cookie) });
}

const shortUrlOf = (code: string) => `${TEST_SHORT_URL_BASE}/${code}`;

describe('GET /api/v1/urls/:id/qr: output', () => {
  it('returns an SVG that decodes to the short URL by default', async () => {
    const { cookie, url } = await userWithLink();

    const response = await fetchQr(buildQrPath(url.id), cookie);

    expect(response.status).toBe(200);
    expect(response.headers.get('Content-Type')).toBe('image/svg+xml');
    expect(decodeSvg(await response.text())).toBe(shortUrlOf('qr00001'));
  });

  it('returns a PNG that decodes to the short URL', async () => {
    const { cookie, url } = await userWithLink();

    const response = await fetchQr(buildQrPath(url.id, { format: 'png' }), cookie);

    expect(response.status).toBe(200);
    expect(response.headers.get('Content-Type')).toBe('image/png');
    expect(decodePng(new Uint8Array(await response.arrayBuffer()))).toBe(shortUrlOf('qr00001'));
  });

  it.each([128, 256, 512, 1024])(
    'returns a scannable %ipx PNG, within half a module of the request',
    async (size) => {
      const { cookie, url } = await userWithLink();

      const response = await fetchQr(buildQrPath(url.id, { format: 'png', size }), cookie);
      const bytes = new Uint8Array(await response.arrayBuffer());

      const { width, height } = readPng(bytes);
      const totalModules = 33; // a 25-module code plus the 4-module quiet zone on each side
      expect(width).toBe(height);
      expect(Math.abs(width - size)).toBeLessThanOrEqual(totalModules / 2);
      expect(decodePng(bytes)).toBe(shortUrlOf('qr00001'));
    },
  );

  it('sizes the SVG as requested', async () => {
    const { cookie, url } = await userWithLink();

    const svg = await (await fetchQr(buildQrPath(url.id, { size: 300 }), cookie)).text();

    expect(svg).toContain('width="300" height="300"');
  });

  it('leaves the 4-module quiet zone scanners need, in both formats', async () => {
    const { cookie, url } = await userWithLink();
    const quiet = 4;

    const grid = parseSvgGrid(await (await fetchQr(buildQrPath(url.id), cookie)).text());
    const edgeIsBlank = (cells: boolean[]) => cells.every((cell) => !cell);
    for (let offset = 0; offset < quiet; offset += 1) {
      expect(edgeIsBlank(grid[offset] ?? [true])).toBe(true);
      expect(edgeIsBlank(grid.map((row) => row[offset] ?? true))).toBe(true);
      expect(edgeIsBlank(grid[grid.length - 1 - offset] ?? [true])).toBe(true);
      expect(edgeIsBlank(grid.map((row) => row[row.length - 1 - offset] ?? true))).toBe(true);
    }

    const png = new Uint8Array(
      await (
        await fetchQr(buildQrPath(url.id, { format: 'png', size: 330 }), cookie)
      ).arrayBuffer(),
    );
    const { data, width } = readPng(png);
    const scale = width / grid.length;
    const border = quiet * scale;
    for (let y = 0; y < width; y += 1) {
      for (let x = 0; x < width; x += 1) {
        const inBorder = x < border || y < border || x >= width - border || y >= width - border;
        if (inBorder) expect(data[(y * width + x) * 4]).toBe(255);
      }
    }
  });

  it('encodes the short URL, not the destination, and survives edits to the destination', async () => {
    const { cookie, url } = await userWithLink();
    const before = await (await fetchQr(buildQrPath(url.id), cookie)).text();

    await client.request(
      `/api/v1/urls/${url.id}`,
      jsonRequest(
        'PATCH',
        { originalUrl: 'https://example.org/somewhere-else' },
        cookieHeader(cookie),
      ),
    );
    const after = await (await fetchQr(buildQrPath(url.id), cookie)).text();

    expect(after).toBe(before);
    expect(decodeSvg(after)).toBe(shortUrlOf('qr00001'));
    expect(decodeSvg(after)).not.toContain('example');
  });

  it('is deterministic, so images never need to be stored', async () => {
    const { cookie, url } = await userWithLink();

    const first = new Uint8Array(
      await (await fetchQr(buildQrPath(url.id, { format: 'png' }), cookie)).arrayBuffer(),
    );
    const second = new Uint8Array(
      await (await fetchQr(buildQrPath(url.id, { format: 'png' }), cookie)).arrayBuffer(),
    );

    expect(first).toEqual(second);
  });

  it.each([
    ['a disabled link', { isActive: false }],
    ['an expired link', { expiresAt: new Date(Date.now() - 1000) }],
  ])('still works for %s, since owners may print codes in advance', async (_label, values) => {
    const { cookie, userId } = await userWithLink();
    const url = await insertUrl(db, { ownerUserId: userId, shortCode: 'old0001', ...values });

    const response = await fetchQr(buildQrPath(url.id), cookie);

    expect(response.status).toBe(200);
    expect(decodeSvg(await response.text())).toBe(shortUrlOf('old0001'));
  });
});

describe('GET /api/v1/urls/:id/qr: headers', () => {
  it('shows the image inline by default, with a safe filename', async () => {
    const { cookie, url } = await userWithLink();

    const response = await fetchQr(buildQrPath(url.id), cookie);

    expect(response.headers.get('Content-Disposition')).toBe('inline; filename="qr-qr00001.svg"');
  });

  it.each([
    ['svg', 'attachment; filename="qr-qr00001.svg"'],
    ['png', 'attachment; filename="qr-qr00001.png"'],
  ] as const)('offers a %s download on request', async (format, expected) => {
    const { cookie, url } = await userWithLink();

    const response = await fetchQr(buildQrPath(url.id, { format, download: true }), cookie);

    expect(response.headers.get('Content-Disposition')).toBe(expected);
  });

  it('is cacheable only privately, locked down, and not sniffable', async () => {
    const { cookie, url } = await userWithLink();

    const response = await fetchQr(buildQrPath(url.id), cookie);

    expect(response.headers.get('Cache-Control')).toBe('private, max-age=3600');
    expect(response.headers.get('Content-Security-Policy')).toBe("default-src 'none'");
    expect(response.headers.get('X-Content-Type-Options')).toBe('nosniff');
  });
});

describe('GET /api/v1/urls/:id/qr: access', () => {
  it('requires a session', async () => {
    const { url } = await userWithLink();

    const response = await fetchQr(buildQrPath(url.id));

    expect(response.status).toBe(401);
    expect(response.headers.get('Content-Type')).toContain('application/json');
  });

  it.each([
    ['another user’s link', 'other'],
    ['an unknown link', 'unknown'],
    ['a malformed id', 'malformed'],
  ])('answers 404 for %s without rendering anything', async (_label, kind) => {
    const { cookie } = await userWithLink();
    const grace = await signUp('grace@example.com');
    const others = await insertUrl(db, { ownerUserId: grace.userId });
    const id = { other: others.id, unknown: NO_SUCH_ID, malformed: 'not-a-uuid' }[kind] ?? '';

    const response = await fetchQr(buildQrPath(id), cookie);

    expect(response.status).toBe(404);
    expect(response.headers.get('Content-Type')).toContain('application/json');
    expect(apiErrorSchema.parse(await response.json()).error.code).toBe('URL_NOT_FOUND');
  });

  it('lets a guest fetch the code for their own link, but not for a user’s', async () => {
    const guest = await createGuestLinks(client, 1);
    const [guestUrl] = await db.select().from(urls);
    const { url: usersUrl } = await userWithLink('usr0001');

    const own = await fetchQr(buildQrPath(guestUrl?.id ?? ''), guest.guestCookie);
    const foreign = await fetchQr(buildQrPath(usersUrl.id), guest.guestCookie);

    expect(own.status).toBe(200);
    expect(decodeSvg(await own.text())).toBe(shortUrlOf(guestUrl?.shortCode ?? ''));
    expect(foreign.status).toBe(404);
  });

  it('does not expose a stranger’s guest link to a logged-in user', async () => {
    const stranger = await insertUrl(db, {
      ownerAnonymousSessionId: (await insertAnonymousSession(db)).id,
    });
    const { cookie } = await signUp('ada@example.com');

    expect((await fetchQr(buildQrPath(stranger.id), cookie)).status).toBe(404);
  });

  it('is gone once the link is deleted', async () => {
    const { cookie, url } = await userWithLink();
    await client.request(`/api/v1/urls/${url.id}`, jsonRequest('DELETE', {}, cookieHeader(cookie)));

    expect((await fetchQr(buildQrPath(url.id), cookie)).status).toBe(404);
  });

  it('is subject to the read rate limit', async () => {
    const { cookie, url } = await userWithLink();
    const limited = createTestClient(db, {
      READ_RATE_LIMITER: { limit: () => Promise.resolve({ success: false }) },
    });

    const response = await limited.request(buildQrPath(url.id), { headers: cookieHeader(cookie) });

    expect(response.status).toBe(429);
  });
});

describe('GET /api/v1/urls/:id/qr: validation', () => {
  it.each(['format=gif', 'format=SVG', 'size=100', 'size=2000', 'size=abc', 'download=yes'])(
    'rejects %s',
    async (query) => {
      const { cookie, url } = await userWithLink();

      const response = await fetchQr(`/api/v1/urls/${url.id}/qr?${query}`, cookie);

      expect(response.status).toBe(400);
      expect(apiErrorSchema.parse(await response.json()).error.code).toBe('VALIDATION_FAILED');
    },
  );
});
