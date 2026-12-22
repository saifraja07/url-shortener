import { useState } from 'react';
import { Link } from 'react-router-dom';
import type { UrlResource } from '@url-shortener/shared';
import { CopyButton } from '../../../components/copy-button';
import { getApiErrorMessage } from '../../../lib/api-error-message';
import { useUpdateUrl } from '../hooks/use-update-url';
import { DeleteLinkControl } from './delete-link-control';
import { QrCodeToggle } from '../../qr-code/components/qr-code-toggle';
import { EditLinkForm } from './edit-link-form';
import { ACTION_BUTTON_CLASS } from './link-action-styles';
import { StatusBadge } from './status-badge';

function formatDate(isoDate: string): string {
  return new Date(isoDate).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' });
}

export function LinkCard({ url }: { url: UrlResource }) {
  const [isEditing, setIsEditing] = useState(false);
  const toggleActive = useUpdateUrl();

  return (
    <li className="py-5">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <a
          href={url.shortUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="break-all font-semibold text-teal-800 underline-offset-4 hover:underline"
        >
          {url.shortUrl}
        </a>
        <StatusBadge status={url.status} />
        <span className="text-sm text-stone-600">
          {url.clickCount} {url.clickCount === 1 ? 'click' : 'clicks'}
        </span>
      </div>
      <p className="mt-1 truncate text-sm text-stone-600" title={url.originalUrl}>
        {url.originalUrl}
      </p>
      <p className="mt-1 text-xs text-stone-500">
        Created {formatDate(url.createdAt)}
        {url.expiresAt !== null &&
          ` · ${url.status === 'expired' ? 'Expired' : 'Expires'} ${formatDate(url.expiresAt)}`}
      </p>

      <div className="mt-3 flex flex-wrap items-center gap-2">
        <CopyButton text={url.shortUrl} label={`link ${url.shortCode}`} />
        <button
          type="button"
          disabled={toggleActive.isPending}
          onClick={() => {
            toggleActive.mutate({ id: url.id, input: { isActive: !url.isActive } });
          }}
          aria-label={`${url.isActive ? 'Disable' : 'Enable'} link ${url.shortCode}`}
          className={ACTION_BUTTON_CLASS}
        >
          {url.isActive ? 'Disable' : 'Enable'}
        </button>
        <button
          type="button"
          aria-expanded={isEditing}
          onClick={() => {
            setIsEditing((current) => !current);
          }}
          aria-label={`Edit link ${url.shortCode}`}
          className={ACTION_BUTTON_CLASS}
        >
          Edit
        </button>
        <Link
          to={`/dashboard/links/${url.id}`}
          aria-label={`View statistics for link ${url.shortCode}`}
          className={ACTION_BUTTON_CLASS}
        >
          Statistics
        </Link>
        <QrCodeToggle url={url} />
        <DeleteLinkControl url={url} />
      </div>

      {toggleActive.isError && (
        <p role="alert" className="mt-2 text-sm text-red-700">
          {getApiErrorMessage(toggleActive.error)}
        </p>
      )}
      {isEditing && (
        <EditLinkForm
          url={url}
          onClose={() => {
            setIsEditing(false);
          }}
        />
      )}
    </li>
  );
}
