import { Link } from 'react-router-dom';
import { ERROR_CODES } from '@url-shortener/shared';
import { ApiRequestError } from '../../../services/api-client';
import { AUTH_LINK_CLASS } from '../../auth/components/auth-card';
import { QrCodePanel } from '../../qr-code/components/qr-code-panel';
import { ACTION_BUTTON_CLASS } from '../../manage-urls/components/link-action-styles';
import { useUrlDetails } from '../hooks/use-url-details';
import { LinkAnalyticsPanel } from './link-analytics-panel';
import { LinkDetailsHeader } from './link-details-header';

export function LinkDetails({ urlId }: { urlId: string }) {
  const details = useUrlDetails(urlId);

  if (details.isPending) {
    return (
      <p role="status" className="py-16 text-center text-sm text-stone-500">
        Loading…
      </p>
    );
  }

  if (details.isError) {
    const isMissing =
      details.error instanceof ApiRequestError && details.error.code === ERROR_CODES.URL_NOT_FOUND;
    return isMissing ? (
      <div className="space-y-3 py-16 text-center">
        <h1 className="text-2xl font-bold tracking-tight">Link not found</h1>
        <p className="text-stone-600">
          It may have been deleted, or it belongs to another account.
        </p>
        <Link to="/dashboard" className={AUTH_LINK_CLASS}>
          Back to your links
        </Link>
      </div>
    ) : (
      <div
        role="alert"
        className="flex items-center justify-between gap-3 py-16 text-sm text-red-700"
      >
        <span>We couldn&rsquo;t load this link.</span>
        <button
          type="button"
          onClick={() => void details.refetch()}
          className={ACTION_BUTTON_CLASS}
        >
          Try again
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-8 pt-4">
      <LinkDetailsHeader url={details.data} />
      <section aria-labelledby="qr-heading" className="space-y-3">
        <h2 id="qr-heading" className="text-lg font-semibold">
          QR code
        </h2>
        <QrCodePanel url={details.data} />
      </section>
      <LinkAnalyticsPanel urlId={urlId} />
    </div>
  );
}
