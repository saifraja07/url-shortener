import type { AuthUser } from '@url-shortener/shared';
import type { Bindings } from './config/env';
import type { Database } from './db/client';
import type { PasswordHasher } from './lib/password-hasher';

export interface GuestSessionContext {
  id: string;
  expiresAt: Date;
}

export interface Variables {
  db: Database;
  passwordHasher: PasswordHasher;
  /**
   * Registers work to finish after the response is sent (e.g. recording a click). The database
   * connection is kept open until all registered work has settled.
   */
  runInBackground: (task: Promise<unknown>) => void;
  /** Present only on routes mounted behind requireAuth. */
  user: AuthUser;
  /** Present only on routes mounted behind the guest-session middleware. */
  guestSession: GuestSessionContext;
}

export interface AppEnv {
  Bindings: Bindings;
  Variables: Variables;
}
