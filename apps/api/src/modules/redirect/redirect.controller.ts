import type { Context } from 'hono';
import type { AppEnv } from '../../app-env';
import { recordClick } from '../analytics/analytics.service';
import { buildClickEvent } from '../analytics/click-event';
import { readCfCountry } from '../analytics/request-country';
import { resolveRedirectTarget } from './redirect.service';

function ownHostnames(env: AppEnv['Bindings']): string[] {
  return [new URL(env.SHORT_URL_BASE).hostname, new URL(env.WEB_ORIGIN).hostname];
}

export async function redirectToDestination(c: Context<AppEnv, '/:code'>) {
  const target = await resolveRedirectTarget(c.var.db, c.req.param('code'));

  // HEAD requests (link checkers, prefetch probes) are not clicks.
  if (c.req.method === 'GET') {
    const click = buildClickEvent({
      urlId: target.urlId,
      userAgent: c.req.header('User-Agent'),
      referer: c.req.header('Referer'),
      country: readCfCountry(c.req.raw),
      ownHosts: ownHostnames(c.env),
    });
    // Recorded after the response is sent, so analytics can never slow down or break a redirect.
    if (click) c.var.runInBackground(recordClick(c.var.db, click));
  }

  // A 302 must never be cached, otherwise edits, disabling and expiry would not take effect.
  c.header('Cache-Control', 'no-store');
  return c.redirect(target.destination, 302);
}
