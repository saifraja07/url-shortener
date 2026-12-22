import { useId, useState } from 'react';
import type { UrlResource } from '@url-shortener/shared';
import { CopyButton } from '../../../components/copy-button';
import { DeleteLinkControl } from '../../manage-urls/components/delete-link-control';
import { QrCodePanel } from '../../qr-code/components/qr-code-panel';
import { QrCodeButton } from '../../qr-code/components/qr-code-toggle';
import { useRecentUrls } from '../hooks/use-recent-urls';

function formatCreatedAt(isoDate: string): string {
  return new Date(isoDate).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' });
}

function RecentLinkItem({ url }: { url: UrlResource }) {
  const [isQrOpen, setIsQrOpen] = useState(false);
  const qrPanelId = useId();

  return (
    <li className="flex flex-col gap-3 py-3">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between sm:gap-3">
        <div className="min-w-0">
          <a
            href={url.shortUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="block font-medium break-all text-teal-800 underline-offset-4 hover:underline"
          >
            {url.shortUrl}
          </a>
          <p className="truncate text-sm text-stone-600" title={url.originalUrl}>
            {url.originalUrl}
          </p>
          <p className="text-xs text-stone-500">
            {url.clickCount} {url.clickCount === 1 ? 'click' : 'clicks'} ·{' '}
            {formatCreatedAt(url.createdAt)}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto">
          <CopyButton text={url.shortUrl} label={`link ${url.shortCode}`} />
          <QrCodeButton
            url={url}
            isOpen={isQrOpen}
            controls={qrPanelId}
            onToggle={() => {
              setIsQrOpen((current) => !current);
            }}
          />
          <DeleteLinkControl url={url} />
        </div>
      </div>
      {isQrOpen && (
        <div id={qrPanelId}>
          <QrCodePanel url={url} />
        </div>
      )}
    </li>
  );
}

export function RecentLinks() {
  const recentUrls = useRecentUrls();

  return (
    <section
      aria-labelledby="recent-links-heading"
      className="rounded-2xl border border-stone-200 bg-white p-5"
    >
      <h2 id="recent-links-heading" className="text-base font-semibold text-stone-900">
        Recent links
      </h2>

      {recentUrls.isPending && (
        <p role="status" className="mt-4 text-sm text-stone-500">
          Loading your links…
        </p>
      )}

      {recentUrls.isError && (
        <div
          role="alert"
          className="mt-4 flex items-center justify-between gap-3 text-sm text-red-700"
        >
          <span>We couldn&rsquo;t load your links.</span>
          <button
            type="button"
            onClick={() => void recentUrls.refetch()}
            className="rounded-lg border border-red-200 px-3 py-1.5 font-medium hover:bg-red-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-700"
          >
            Try again
          </button>
        </div>
      )}

      {recentUrls.isSuccess && recentUrls.data.data.length === 0 && (
        <p className="mt-4 text-sm text-stone-500">Links you create will show up here.</p>
      )}

      {recentUrls.isSuccess && recentUrls.data.data.length > 0 && (
        <ul className="mt-2 divide-y divide-stone-100">
          {recentUrls.data.data.map((url) => (
            <RecentLinkItem key={url.id} url={url} />
          ))}
        </ul>
      )}
    </section>
  );
}
