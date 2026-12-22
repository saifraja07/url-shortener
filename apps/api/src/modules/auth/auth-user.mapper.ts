import type { AuthUser } from '@url-shortener/shared';
import type { UserRecord } from '../../db/schema';

/** The only place user rows become API objects; the password hash can never leak through here. */
export function toAuthUser(user: UserRecord): AuthUser {
  return {
    id: user.id,
    email: user.email,
    displayName: user.displayName,
    createdAt: user.createdAt.toISOString(),
  };
}
