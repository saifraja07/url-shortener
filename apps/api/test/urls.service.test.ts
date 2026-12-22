import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { urls } from '../src/db/schema';
import { AppError } from '../src/lib/app-error';
import { MAX_SHORT_CODE_ATTEMPTS, createUrlForOwner } from '../src/modules/urls/urls.service';
import { insertAnonymousSession, insertUrl } from './helpers/factories';
import { createTestDatabase } from './helpers/test-database';

const testDatabase = await createTestDatabase();
const { db } = testDatabase;

beforeEach(async () => {
  await testDatabase.resetData();
});
afterAll(async () => {
  await testDatabase.close();
});

const OPTIONS = { shortUrlBase: 'https://sho.rt' };

function sequenceGenerator(codes: string[]) {
  let index = 0;
  return () => {
    const code = codes[Math.min(index, codes.length - 1)];
    index += 1;
    if (code === undefined) throw new Error('No codes supplied');
    return code;
  };
}

describe('createUrlForOwner short-code collisions', () => {
  it('retries with a new code when the generated one is already taken', async () => {
    const session = await insertAnonymousSession(db);
    await insertUrl(db, { ownerAnonymousSessionId: session.id, shortCode: 'taken01' });
    const generator = sequenceGenerator(['taken01', 'taken01', 'free002']);

    const created = await createUrlForOwner(
      db,
      { type: 'guest', anonymousSessionId: session.id },
      { originalUrl: 'https://example.com' },
      { ...OPTIONS, generateShortCode: generator },
    );

    expect(created.shortCode).toBe('free002');
    expect(await db.select().from(urls)).toHaveLength(2);
  });

  it('gives up after a bounded number of attempts with a 503', async () => {
    const session = await insertAnonymousSession(db);
    await insertUrl(db, { ownerAnonymousSessionId: session.id, shortCode: 'taken01' });
    let attempts = 0;

    const failure = await createUrlForOwner(
      db,
      { type: 'guest', anonymousSessionId: session.id },
      { originalUrl: 'https://example.com' },
      {
        ...OPTIONS,
        generateShortCode: () => {
          attempts += 1;
          return 'taken01';
        },
      },
    ).catch((error: unknown) => error);

    expect(failure).toBeInstanceOf(AppError);
    expect((failure as AppError).code).toBe('SHORT_CODE_GENERATION_FAILED');
    expect((failure as AppError).status).toBe(503);
    expect(attempts).toBe(MAX_SHORT_CODE_ATTEMPTS);
  });
});
