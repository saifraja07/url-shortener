import type { Context } from 'hono';
import { cors } from 'hono/cors';
import type { AppEnv } from '../app-env';

/** Allows credentialed cross-origin calls only from the single configured web origin. */
export const corsMiddleware = cors({
  origin: (origin, c) => {
    // Hono types the context env as `any` in this callback; this app's env is AppEnv.
    const { WEB_ORIGIN } = (c as Context<AppEnv>).env;
    return origin === WEB_ORIGIN ? origin : null;
  },
  credentials: true,
  allowMethods: ['GET', 'POST', 'PATCH', 'DELETE', 'OPTIONS'],
  allowHeaders: ['Content-Type'],
  maxAge: 600,
});
