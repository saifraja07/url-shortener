/**
 * Short codes that must never be issued, because they would collide with application routes
 * or invite phishing-style impersonation. Compared case-insensitively.
 */
export const RESERVED_SHORT_CODES: readonly string[] = [
  'api',
  'app',
  'admin',
  'assets',
  'auth',
  'dashboard',
  'docs',
  'health',
  'help',
  'login',
  'logout',
  'privacy',
  'register',
  'settings',
  'signin',
  'signup',
  'static',
  'status',
  'support',
  'terms',
];

export function isReservedShortCode(shortCode: string): boolean {
  return RESERVED_SHORT_CODES.includes(shortCode.toLowerCase());
}
