import { Link } from 'react-router-dom';
import type { UrlResource } from '@url-shortener/shared';
import { CopyButton } from '../../../components/copy-button';
import { AUTH_LINK_CLASS } from '../../auth/components/auth-card';
import { StatusBadge } from '../../manage-urls/components/status-badge';

function formatDate(isoDate: string): string {
  return new Date(isoDate).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' });
}

export function LinkDetailsHeader({ url }: { url: UrlResource }) {
  return (
    <header className="space-y-3">
      <Link to="/dashboard" className={AUTH_LINK_CLASS}>
        ← Back to your links
      </Link>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
        <h1 className="text-2xl font-bold tracking-tight break-all">{url.shortUrl}</h1>
        <StatusBadge status={url.status} />
        <CopyButton text={url.shortUrl} label="short link" />
      </div>
      <p className="text-sm break-all text-stone-600">
        Goes to{' '}
        <a
          href={url.originalUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="text-teal-800 underline-offset-4 hover:underline"
        >
          {url.originalUrl}
        </a>
      </p>
      <p className="text-xs text-stone-500">
        Created {formatDate(url.createdAt)}
        {url.expiresAt !== null &&
          ` · ${url.status === 'expired' ? 'Expired' : 'Expires'} ${formatDate(url.expiresAt)}`}
      </p>
    </header>
  );
}
