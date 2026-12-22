import { z } from 'zod';
import { API_VERSION_PREFIX } from '../constants/api.constants';
import {
  DEFAULT_QR_FORMAT,
  DEFAULT_QR_SIZE,
  QR_FORMATS,
  QR_MAX_SIZE,
  QR_MIN_SIZE,
  type QrFormat,
} from '../constants/qr.constants';

export const qrQuerySchema = z.object({
  format: z.enum(QR_FORMATS).default(DEFAULT_QR_FORMAT),
  /** Target width/height in pixels. PNGs use the nearest whole number of pixels per module. */
  size: z.coerce.number().int().min(QR_MIN_SIZE).max(QR_MAX_SIZE).default(DEFAULT_QR_SIZE),
  /** Ask the browser to save the image instead of showing it. */
  download: z
    .enum(['1', 'true', '0', 'false'])
    .default('0')
    .transform((value) => value === '1' || value === 'true'),
});

export type QrQuery = z.output<typeof qrQuerySchema>;

export interface QrPathOptions {
  format?: QrFormat;
  size?: number;
  download?: boolean;
}

/** The API path of a link's QR code image, e.g. for an <img src> or a download link. */
export function buildQrPath(urlId: string, options: QrPathOptions = {}): string {
  const params = new URLSearchParams();
  if (options.format !== undefined) params.set('format', options.format);
  if (options.size !== undefined) params.set('size', String(options.size));
  if (options.download === true) params.set('download', '1');

  const query = params.toString();
  return `${API_VERSION_PREFIX}/urls/${urlId}/qr${query === '' ? '' : `?${query}`}`;
}
