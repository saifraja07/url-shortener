import { createMiddleware } from 'hono/factory';
import type { AppEnv } from '../app-env';
import type { Bindings } from '../config/env';
import { createDatabase, type DatabaseHandle } from '../db/client';

export type DatabaseProvider = (bindings: Bindings) => DatabaseHandle;

export const createHyperdriveDatabase: DatabaseProvider = (bindings) =>
  createDatabase(bindings.HYPERDRIVE.connectionString);

export function createDatabaseMiddleware(provider: DatabaseProvider) {
  return createMiddleware<AppEnv>(async (c, next) => {
    const { db, close } = provider(c.env);
    const backgroundTasks: Promise<unknown>[] = [];
    c.set('db', db);
    c.set('runInBackground', (task) => {
      backgroundTasks.push(task);
    });

    try {
      await next();
    } finally {
      // Closing the connection right after responding would cut off background work that still
      // needs it, so the close waits for every registered task to settle first.
      c.executionCtx.waitUntil(
        Promise.allSettled(backgroundTasks)
          .then(() => close())
          .catch(() => undefined),
      );
    }
  });
}
