import { and, eq, ne } from 'drizzle-orm';
import type { Database } from '../../db/client';
import { authSessions, users } from '../../db/schema';

export async function findUserById(db: Database, id: string) {
  const [user] = await db.select().from(users).where(eq(users.id, id)).limit(1);
  return user;
}

export async function updateUserProfile(
  db: Database,
  id: string,
  patch: { displayName?: string | null; email?: string },
) {
  const [user] = await db.update(users).set(patch).where(eq(users.id, id)).returning();
  return user;
}

export async function updateUserPasswordHash(db: Database, id: string, passwordHash: string) {
  await db.update(users).set({ passwordHash }).where(eq(users.id, id));
}

/** Every session except the one making the request. */
export async function deleteSessionsExcept(db: Database, userId: string, keepTokenHash: string) {
  await db
    .delete(authSessions)
    .where(and(eq(authSessions.userId, userId), ne(authSessions.tokenHash, keepTokenHash)));
}

/**
 * Deletes the user. The database cascades from here: sessions, links, click events and daily
 * stats go with the user; guest sessions they claimed keep existing, with the claimer unset.
 */
export async function deleteUserById(db: Database, id: string): Promise<boolean> {
  const deleted = await db.delete(users).where(eq(users.id, id)).returning({ id: users.id });
  return deleted.length > 0;
}
