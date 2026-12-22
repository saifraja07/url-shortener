import type { UrlResource } from '@url-shortener/shared';
import { CopyButton } from '../../../components/copy-button';
import { QrCodeToggle } from '../../qr-code/components/qr-code-toggle';

export function ShortLinkResult({ url }: { url: UrlResource }) {
  return (
    <section
      aria-labelledby="short-link-result-heading"
      className="rounded-2xl border border-teal-200 bg-teal-50 p-5"
    >
      <h2 id="short-link-result-heading" className="text-sm font-medium text-teal-900">
        Your short link is ready
      </h2>
      <div className="mt-3 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <a
          href={url.shortUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="min-w-0 break-all text-lg font-semibold text-teal-800 underline-offset-4 hover:underline"
        >
          {url.shortUrl}
        </a>
        <div className="self-start">
          <CopyButton text={url.shortUrl} label="short link" />
        </div>
      </div>
      <div className="mt-3 flex flex-wrap items-center gap-2">
        <QrCodeToggle url={url} />
      </div>
      <p className="mt-2 truncate text-sm text-stone-600" title={url.originalUrl}>
        {url.originalUrl}
      </p>
    </section>
  );
}
