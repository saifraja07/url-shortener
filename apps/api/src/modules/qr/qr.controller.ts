import type { Context } from 'hono';
import { qrQuerySchema } from '@url-shortener/shared';
import type { AppEnv } from '../../app-env';
import { parseQuery } from '../../lib/request-validation';
import { parseUrlId } from '../urls/url-id';
import { resolveUrlOwner } from '../urls/url-owner.resolver';
import { getUrlForOwner } from '../urls/urls.service';
import { generateQrImage } from './qr.service';

export async function getQrCode(c: Context<AppEnv>) {
  const id = parseUrlId(c);
  const query = parseQuery(c, qrQuerySchema);
  const owner = await resolveUrlOwner(c, { createIfMissing: false });

  // Ownership first: nothing is rendered for a link the caller does not own. The code encodes
  // the SHORT url (not the destination), so edits, disabling and expiry keep working for
  // printed codes.
  const url = await getUrlForOwner(c.var.db, owner, id, c.env.SHORT_URL_BASE);
  const image = await generateQrImage(url.shortUrl, query);

  const disposition = query.download ? 'attachment' : 'inline';
  return new Response(image.body, {
    status: 200,
    headers: {
      'Content-Type': image.contentType,
      'Content-Disposition': `${disposition}; filename="qr-${url.shortCode}.${image.fileExtension}"`,
      // Private (depends on who is asking) but cacheable: a link's short code never changes.
      'Cache-Control': 'private, max-age=3600',
      // The SVG is generated from a boolean matrix and has no scripts; this forbids any anyway.
      'Content-Security-Policy': "default-src 'none'",
    },
  });
}
