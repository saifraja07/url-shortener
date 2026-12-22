import { anonymousSessions, urls, users } from '../../src/db/schema';
import type { TestDatabase } from './test-database';

const ONE_DAY_MS = 24 * 60 * 60 * 1000;

let sequence = 0;
function nextSequence(): number {
  sequence += 1;
  return sequence;
}

export async function insertUser(
  db: TestDatabase,
  email = `user-${String(nextSequence())}@example.com`,
) {
  const [user] = await db.insert(users).values({ email, passwordHash: 'hash' }).returning();
  if (!user) throw new Error('Failed to insert user');
  return user;
}

export async function insertAnonymousSession(db: TestDatabase) {
  const [session] = await db
    .insert(anonymousSessions)
    .values({
      tokenHash: `token-hash-${String(nextSequence())}`,
      expiresAt: new Date(Date.now() + ONE_DAY_MS),
    })
    .returning();
  if (!session) throw new Error('Failed to insert anonymous session');
  return session;
}

export async function insertUrl(db: TestDatabase, values: Partial<typeof urls.$inferInsert>) {
  const [url] = await db
    .insert(urls)
    .values({
      shortCode: `code${String(nextSequence())}`,
      originalUrl: 'https://example.com/page',
      ...values,
    })
    .returning();
  if (!url) throw new Error('Failed to insert url');
  return url;
}
