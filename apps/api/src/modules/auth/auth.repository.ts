import { and, desc, eq, gt, ne, sql } from 'drizzle-orm';
import type { Database } from '../../db/client';
import { authSessions, users } from '../../db/schema';

export async function insertUser(
  db: Database,
  values: { email: string; passwordHash: string; displayName: string | null },
) {
  const [user] = await db.insert(users).values(values).returning();
  if (!user) throw new Error('Failed to insert user');
  return user;
}

export async function findUserByEmail(db: Database, email: string) {
  const [user] = await db.select().from(users).where(eq(users.email, email)).limit(1);
  return user;
}

export async function insertAuthSession(
  db: Database,
  values: { userId: string; tokenHash: string; expiresAt: Date; deviceLabel: string },
) {
  await db.insert(authSessions).values(values);
}

export async function findUserByActiveSession(db: Database, tokenHash: string, now: Date) {
  const [row] = await db
    .select({
      user: users,
      session: { id: authSessions.id, lastUsedAt: authSessions.lastUsedAt },
    })
    .from(authSessions)
    .innerJoin(users, eq(authSessions.userId, users.id))
    .where(and(eq(authSessions.tokenHash, tokenHash), gt(authSessions.expiresAt, now)))
    .limit(1);
  return row;
}

export async function touchAuthSession(db: Database, sessionId: string, now: Date) {
  await db.update(authSessions).set({ lastUsedAt: now }).where(eq(authSessions.id, sessionId));
}

/** The user's live sessions, most recently used first. The token hash never leaves this function. */
export async function listActiveSessions(
  db: Database,
  userId: string,
  currentTokenHash: string,
  now: Date,
) {
  return db
    .select({
      id: authSessions.id,
      deviceLabel: authSessions.deviceLabel,
      createdAt: authSessions.createdAt,
      lastUsedAt: authSessions.lastUsedAt,
      expiresAt: authSessions.expiresAt,
      isCurrent: sql<boolean>`${authSessions.tokenHash} = ${currentTokenHash}`,
    })
    .from(authSessions)
    .where(and(eq(authSessions.userId, userId), gt(authSessions.expiresAt, now)))
    .orderBy(desc(authSessions.lastUsedAt), desc(authSessions.id));
}

/** Scoped to the user in the DELETE itself, so one user can never revoke another's session. */
export async function deleteSessionOfUser(
  db: Database,
  userId: string,
  sessionId: string,
  currentTokenHash: string,
) {
  const [deleted] = await db
    .delete(authSessions)
    .where(and(eq(authSessions.id, sessionId), eq(authSessions.userId, userId)))
    .returning({ tokenHash: authSessions.tokenHash });
  return deleted && { wasCurrent: deleted.tokenHash === currentTokenHash };
}

export async function deleteOtherSessionsOfUser(
  db: Database,
  userId: string,
  currentTokenHash: string,
) {
  const deleted = await db
    .delete(authSessions)
    .where(and(eq(authSessions.userId, userId), ne(authSessions.tokenHash, currentTokenHash)))
    .returning({ id: authSessions.id });
  return deleted.length;
}

export async function deleteAuthSession(db: Database, tokenHash: string) {
  await db.delete(authSessions).where(eq(authSessions.tokenHash, tokenHash));
}
