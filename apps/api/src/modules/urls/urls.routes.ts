import { Hono } from 'hono';
import type { AppEnv } from '../../app-env';
import {
  createUrl,
  deleteUrl,
  getUrl,
  getUrlAnalyticsHandler,
  getUrlSummary,
  listUrls,
  updateUrl,
} from './urls.controller';

// Both guests and signed-in users own URLs; the owner is resolved per request and every
// per-link query is scoped to that owner.
export const urlsRoutes = new Hono<AppEnv>()
  .post('/', createUrl)
  .get('/', listUrls)
  // Registered before '/:id' so "summary" is never parsed as an id.
  .get('/summary', getUrlSummary)
  .get('/:id', getUrl)
  .get('/:id/analytics', getUrlAnalyticsHandler)
  .patch('/:id', updateUrl)
  .delete('/:id', deleteUrl);
