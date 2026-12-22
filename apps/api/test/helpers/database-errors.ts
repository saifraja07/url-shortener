import { expect } from 'vitest';
import { POSTGRES_ERROR_CODES, findPostgresError } from '../../src/lib/postgres-error';

export { POSTGRES_ERROR_CODES };

export async function expectDatabaseError(
  operation: PromiseLike<unknown>,
  expected: { code: string; constraint?: string },
): Promise<void> {
  const error = await Promise.resolve(operation).then(
    () => undefined,
    (caught: unknown) => caught ?? new Error('Rejected without a reason'),
  );

  expect(error, 'expected the database operation to fail').toBeDefined();
  const details = findPostgresError(error);
  expect(details?.code).toBe(expected.code);
  if (expected.constraint) {
    expect(details?.constraint).toBe(expected.constraint);
  }
}
