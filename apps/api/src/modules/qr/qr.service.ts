import { QR_QUIET_ZONE_MODULES, type QrQuery } from '@url-shortener/shared';
import { encodeQrMatrix, layoutFor, pixelsPerModule } from '../../lib/qr/qr-matrix';
import { renderQrPng } from '../../lib/qr/qr-png';
import { renderQrSvg } from '../../lib/qr/qr-svg';

export interface QrImage {
  body: Uint8Array;
  contentType: string;
  fileExtension: string;
}

/**
 * Renders a QR code for `text` on demand. Nothing is stored: the same input always yields the
 * same bytes, so the image can be regenerated whenever it is needed.
 */
export async function generateQrImage(
  text: string,
  options: Pick<QrQuery, 'format' | 'size'>,
): Promise<QrImage> {
  const matrix = encodeQrMatrix(text);

  if (options.format === 'png') {
    const { totalModules } = layoutFor(matrix, QR_QUIET_ZONE_MODULES);
    const body = await renderQrPng(matrix, {
      scale: pixelsPerModule(totalModules, options.size),
      quietZoneModules: QR_QUIET_ZONE_MODULES,
    });
    return { body, contentType: 'image/png', fileExtension: 'png' };
  }

  const svg = renderQrSvg(matrix, { size: options.size, quietZoneModules: QR_QUIET_ZONE_MODULES });
  return {
    body: new TextEncoder().encode(svg),
    contentType: 'image/svg+xml',
    fileExtension: 'svg',
  };
}
