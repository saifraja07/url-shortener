import { Link } from 'react-router-dom';
import { GUEST_SESSION_TTL_DAYS } from '@url-shortener/shared';
import { AUTH_LINK_CLASS } from '../features/auth/components/auth-card';
import { useCurrentUser } from '../features/auth/hooks/use-current-user';
import { useClaimNotice } from '../features/auth/hooks/use-claim-notice';
import { RecentLinks } from '../features/shorten-url/components/recent-links';
import { ShortenUrlForm } from '../features/shorten-url/components/shorten-url-form';
import { AppLayout } from '../layouts/app-layout';

function ClaimedLinksNotice({ count, onDismiss }: { count: number; onDismiss: () => void }) {
  return (
    <div
      role="status"
      className="flex items-start justify-between gap-3 rounded-2xl border border-teal-200 bg-teal-50 p-4 text-sm text-teal-900"
    >
      <p>
        We added {count} {count === 1 ? 'link' : 'links'} you created as a guest to your account.
      </p>
      <button
        type="button"
        onClick={onDismiss}
        className="shrink-0 font-medium underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-700"
      >
        Dismiss
      </button>
    </div>
  );
}

export function HomePage() {
  const currentUser = useCurrentUser();
  const { claimedUrlCount, dismiss } = useClaimNotice();
  const isSignedOut = currentUser.isSuccess && currentUser.data === null;

  return (
    <AppLayout>
      <div className="space-y-10 pt-8 sm:pt-16">
        <div className="space-y-3 text-center">
          <h1 className="text-4xl font-bold tracking-tight text-balance sm:text-5xl">
            Make long links short.
          </h1>
          <p className="text-lg text-stone-600 text-balance">
            Paste a link, get a short one.{currentUser.data ? '' : ' No account needed.'}
          </p>
        </div>

        {claimedUrlCount > 0 && <ClaimedLinksNotice count={claimedUrlCount} onDismiss={dismiss} />}
        <ShortenUrlForm />
        <RecentLinks />

        {isSignedOut && (
          <p className="text-center text-sm text-stone-500">
            Your links are kept in this browser for {GUEST_SESSION_TTL_DAYS} days.{' '}
            <Link to="/register" className={AUTH_LINK_CLASS}>
              Create an account
            </Link>{' '}
            to keep them for good.
          </p>
        )}
      </div>
    </AppLayout>
  );
}
