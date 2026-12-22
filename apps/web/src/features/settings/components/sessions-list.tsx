import type { SessionResource } from '@url-shortener/shared';
import { getApiErrorMessage } from '../../../lib/api-error-message';
import { ACTION_BUTTON_CLASS } from '../../manage-urls/components/link-action-styles';
import { useRevokeOtherSessions, useRevokeSession } from '../hooks/use-revoke-session';
import { useSessions } from '../hooks/use-sessions';

function formatDate(isoDate: string): string {
  return new Date(isoDate).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' });
}

function SessionRow({ session }: { session: SessionResource }) {
  const revoke = useRevokeSession();
  const signedIn = formatDate(session.createdAt);

  return (
    <li className="flex flex-wrap items-center justify-between gap-3 py-4">
      <div className="min-w-0 space-y-0.5">
        <p className="flex flex-wrap items-center gap-2 font-medium">
          {session.deviceLabel}
          {session.isCurrent && (
            <span className="rounded-full bg-teal-50 px-2.5 py-0.5 text-xs font-medium text-teal-800 ring-1 ring-teal-200 ring-inset">
              This device
            </span>
          )}
        </p>
        <p className="text-xs text-stone-500">
          Signed in {signedIn} · Last active {formatDate(session.lastUsedAt)}
        </p>
        {revoke.isError && (
          <p role="alert" className="text-sm text-red-700">
            {getApiErrorMessage(revoke.error)}
          </p>
        )}
      </div>
      <button
        type="button"
        disabled={revoke.isPending}
        onClick={() => {
          revoke.mutate({ id: session.id, isCurrent: session.isCurrent });
        }}
        aria-label={`Sign out ${session.deviceLabel}, signed in ${signedIn}`}
        className={ACTION_BUTTON_CLASS}
      >
        Sign out
      </button>
    </li>
  );
}

export function SessionsList() {
  const sessions = useSessions();
  const revokeOthers = useRevokeOtherSessions();

  if (sessions.isPending) {
    return (
      <p role="status" className="text-sm text-stone-500">
        Loading your devices…
      </p>
    );
  }
  if (sessions.isError) {
    return (
      <div role="alert" className="flex items-center justify-between gap-3 text-sm text-red-700">
        <span>We couldn&rsquo;t load your devices.</span>
        <button
          type="button"
          onClick={() => void sessions.refetch()}
          className={ACTION_BUTTON_CLASS}
        >
          Try again
        </button>
      </div>
    );
  }

  const hasOthers = sessions.data.some((session) => !session.isCurrent);

  return (
    <div>
      <ul className="divide-y divide-stone-100">
        {sessions.data.map((session) => (
          <SessionRow key={session.id} session={session} />
        ))}
      </ul>
      {hasOthers && (
        <div className="pt-4">
          <button
            type="button"
            disabled={revokeOthers.isPending}
            onClick={() => {
              revokeOthers.mutate();
            }}
            className={ACTION_BUTTON_CLASS}
          >
            {revokeOthers.isPending ? 'Signing out…' : 'Sign out all other devices'}
          </button>
          {revokeOthers.isError && (
            <p role="alert" className="pt-2 text-sm text-red-700">
              {getApiErrorMessage(revokeOthers.error)}
            </p>
          )}
        </div>
      )}
    </div>
  );
}
