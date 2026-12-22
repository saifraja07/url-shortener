const HAS_SCHEME = /^[a-z][a-z0-9+.-]*:/i;

/**
 * Lets people paste "example.com/page" by assuming https:// when no scheme was typed.
 * Anything that already has a scheme is left untouched, so unsafe schemes such as
 * "javascript:" are still rejected by validation rather than silently rewritten.
 */
export function normalizeUrlInput(rawValue: string): string {
  const value = rawValue.trim();
  if (value === '' || HAS_SCHEME.test(value) || value.startsWith('//')) return value;
  return `https://${value}`;
}
