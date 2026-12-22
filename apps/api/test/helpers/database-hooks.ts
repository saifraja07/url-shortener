import type { TestDatabase } from './test-database';

type Proceed = () => Promise<unknown>;

/**
 * Wraps a test database so that every `transaction` call goes through `hook`, which decides
 * when (or whether) to let it proceed. Used to simulate slow or failing background writes
 * without touching the code under test. All other queries pass straight through.
 */
export function withTransactionHook(
  db: TestDatabase,
  hook: (proceed: Proceed) => Promise<unknown>,
): TestDatabase {
  const wrapped = new Proxy(db, {
    get(target, property, receiver) {
      const value: unknown = Reflect.get(target, property, receiver);
      if (typeof value !== 'function') return value;

      const method = value as (...args: unknown[]) => unknown;
      if (property === 'transaction') {
        return (...args: unknown[]) => hook(() => Promise.resolve(method.apply(target, args)));
      }
      return method.bind(target);
    },
  });
  // The proxy forwards every member, so it is behaviourally the same type as the database.
  return wrapped;
}
