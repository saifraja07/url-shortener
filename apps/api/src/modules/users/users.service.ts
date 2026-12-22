import {
  ERROR_CODES,
  type ChangePasswordInput,
  type DeleteAccountInput,
  type UpdateProfileInput,
} from '@url-shortener/shared';
import type { Database } from '../../db/client';
import type { UserRecord } from '../../db/schema';
import { AppError } from '../../lib/app-error';
import type { PasswordHasher } from '../../lib/password-hasher';
import { isUniqueViolation } from '../../lib/postgres-error';
import { hashSessionToken } from '../../lib/session-token';
import { USERS_EMAIL_UNIQUE_CONSTRAINT } from '../auth/auth.service';
import {
  deleteSessionsExcept,
  deleteUserById,
  findUserById,
  updateUserPasswordHash,
  updateUserProfile,
} from './users.repository';

/** A field-level failure the UI can show next to the password input. */
function incorrectPassword(field: string): AppError {
  return new AppError(ERROR_CODES.VALIDATION_FAILED, 'Request validation failed.', 400, [
    { path: field, message: 'Incorrect password' },
  ]);
}

async function requireUser(db: Database, userId: string): Promise<UserRecord> {
  const user = await findUserById(db, userId);
  // A valid session always has a user; this only fires if the account vanished mid-request.
  if (!user) throw new AppError(ERROR_CODES.UNAUTHENTICATED, 'You need to sign in.', 401);
  return user;
}

/** Re-checks the current password for sensitive actions, so a stolen session is not enough. */
async function confirmPassword(
  hasher: PasswordHasher,
  user: UserRecord,
  password: string,
  field: string,
): Promise<void> {
  if (!(await hasher.verify(password, user.passwordHash))) throw incorrectPassword(field);
}

export async function updateProfile(
  db: Database,
  hasher: PasswordHasher,
  userId: string,
  input: UpdateProfileInput,
): Promise<UserRecord> {
  const user = await requireUser(db, userId);

  if (input.email !== undefined) {
    await confirmPassword(hasher, user, input.currentPassword ?? '', 'currentPassword');
  }

  const patch = {
    ...(input.displayName !== undefined && { displayName: input.displayName }),
    ...(input.email !== undefined && { email: input.email }),
  };

  try {
    const updated = await updateUserProfile(db, userId, patch);
    if (!updated) throw new AppError(ERROR_CODES.UNAUTHENTICATED, 'You need to sign in.', 401);
    return updated;
  } catch (error) {
    if (isUniqueViolation(error, USERS_EMAIL_UNIQUE_CONSTRAINT)) {
      throw new AppError(
        ERROR_CODES.EMAIL_ALREADY_REGISTERED,
        'An account with this email already exists.',
        409,
      );
    }
    throw error;
  }
}

/**
 * Changes the password and signs out every OTHER session, in one transaction: if someone else
 * had access, they are locked out, while the device making the change stays signed in.
 */
export async function changePassword(
  db: Database,
  hasher: PasswordHasher,
  userId: string,
  currentSessionToken: string,
  input: ChangePasswordInput,
): Promise<void> {
  const user = await requireUser(db, userId);
  await confirmPassword(hasher, user, input.currentPassword, 'currentPassword');

  // Hash before the transaction: it is CPU-heavy and must not hold a connection open.
  const newHash = await hasher.hash(input.newPassword);
  const keepTokenHash = await hashSessionToken(currentSessionToken);

  await db.transaction(async (tx) => {
    await updateUserPasswordHash(tx, userId, newHash);
    await deleteSessionsExcept(tx, userId, keepTokenHash);
  });
}

/** Permanently deletes the account and, through database cascades, everything it owns. */
export async function deleteAccount(
  db: Database,
  hasher: PasswordHasher,
  userId: string,
  input: DeleteAccountInput,
): Promise<void> {
  const user = await requireUser(db, userId);
  await confirmPassword(hasher, user, input.password, 'password');
  await deleteUserById(db, userId);
}
