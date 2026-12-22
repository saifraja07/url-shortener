export const POSTGRES_ERROR_CODES = {
  FOREIGN_KEY_VIOLATION: '23503',
  UNIQUE_VIOLATION: '23505',
  CHECK_VIOLATION: '23514',
  INVALID_TEXT_REPRESENTATION: '22P02',
} as const;

export interface PostgresErrorDetails {
  code: string;
  constraint: string | undefined;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

/** Drizzle wraps driver errors, so walk the cause chain to find the Postgres error. */
export function findPostgresError(error: unknown): PostgresErrorDetails | undefined {
  let current: unknown = error;
  while (isRecord(current)) {
    if (typeof current.code === 'string') {
      const constraint = typeof current.constraint === 'string' ? current.constraint : undefined;
      return { code: current.code, constraint };
    }
    current = current.cause;
  }
  return undefined;
}

export function isUniqueViolation(error: unknown, constraint: string): boolean {
  const details = findPostgresError(error);
  return (
    details?.code === POSTGRES_ERROR_CODES.UNIQUE_VIOLATION && details.constraint === constraint
  );
}
