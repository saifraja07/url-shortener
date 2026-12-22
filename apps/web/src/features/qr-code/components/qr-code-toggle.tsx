import { useId, useState } from 'react';
import type { UrlResource } from '@url-shortener/shared';
import { ACTION_BUTTON_CLASS } from '../../manage-urls/components/link-action-styles';
import { QrCodePanel } from './qr-code-panel';

type QrLink = Pick<UrlResource, 'id' | 'shortCode' | 'shortUrl'>;

interface QrCodeButtonProps {
  url: QrLink;
  isOpen: boolean;
  onToggle: () => void;
  /** The id of the element the button reveals, for assistive technology. */
  controls?: string | undefined;
}

/** Just the button, for layouts that place the revealed panel somewhere else. */
export function QrCodeButton({ url, isOpen, onToggle, controls }: QrCodeButtonProps) {
  return (
    <button
      type="button"
      aria-expanded={isOpen}
      aria-controls={isOpen ? controls : undefined}
      aria-label={`${isOpen ? 'Hide' : 'Show'} QR code for link ${url.shortCode}`}
      onClick={onToggle}
      className={ACTION_BUTTON_CLASS}
    >
      QR code
    </button>
  );
}

/**
 * A button that reveals the link's QR code in place, on its own full-width row. Use it where
 * the surrounding container is already full width; nothing is requested until it is opened.
 */
export function QrCodeToggle({ url }: { url: QrLink }) {
  const [isOpen, setIsOpen] = useState(false);
  const panelId = useId();

  return (
    <>
      <QrCodeButton
        url={url}
        isOpen={isOpen}
        controls={panelId}
        onToggle={() => {
          setIsOpen((current) => !current);
        }}
      />
      {isOpen && (
        <div id={panelId} className="basis-full pt-2">
          <QrCodePanel url={url} />
        </div>
      )}
    </>
  );
}
