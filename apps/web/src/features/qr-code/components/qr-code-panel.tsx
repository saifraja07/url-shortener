import { useState } from 'react';
import { buildQrPath, type UrlResource } from '@url-shortener/shared';
import { ACTION_BUTTON_CLASS } from '../../manage-urls/components/link-action-styles';

const DISPLAY_SIZE_PX = 256;
const PRINT_SIZE_PX = 1024;

/**
 * Shows a link's QR code and offers SVG and PNG downloads. The image is generated on demand by
 * the API (it is never stored), so a plain <img> pointing at it is all that is needed, and the
 * owner check happens server-side with the same session cookie as every other request.
 */
export function QrCodePanel({ url }: { url: Pick<UrlResource, 'id' | 'shortCode' | 'shortUrl'> }) {
  const [hasFailed, setHasFailed] = useState(false);

  if (hasFailed) {
    return (
      <div
        role="alert"
        className="flex items-center justify-between gap-3 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-800"
      >
        <span>We couldn&rsquo;t load the QR code.</span>
        <button
          type="button"
          onClick={() => {
            setHasFailed(false);
          }}
          className={ACTION_BUTTON_CLASS}
        >
          Try again
        </button>
      </div>
    );
  }

  return (
    <div className="flex flex-wrap items-center gap-5 rounded-xl border border-stone-200 bg-white p-4">
      <img
        src={buildQrPath(url.id, { format: 'svg', size: DISPLAY_SIZE_PX })}
        alt={`QR code for ${url.shortUrl}`}
        width={160}
        height={160}
        onError={() => {
          setHasFailed(true);
        }}
        className="size-40 shrink-0 rounded-lg border border-stone-200"
      />
      <div className="space-y-3">
        <p className="text-sm text-stone-600">Scan with a phone camera to open the short link.</p>
        <div className="flex flex-wrap gap-2">
          <a
            href={buildQrPath(url.id, { format: 'svg', download: true })}
            download={`qr-${url.shortCode}.svg`}
            aria-label={`Download SVG QR code for link ${url.shortCode}`}
            className={ACTION_BUTTON_CLASS}
          >
            Download SVG
          </a>
          <a
            href={buildQrPath(url.id, { format: 'png', size: PRINT_SIZE_PX, download: true })}
            download={`qr-${url.shortCode}.png`}
            aria-label={`Download PNG QR code for link ${url.shortCode}`}
            className={ACTION_BUTTON_CLASS}
          >
            Download PNG
          </a>
        </div>
      </div>
    </div>
  );
}
