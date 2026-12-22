import { useState } from 'react';
import type { UrlResource } from '@url-shortener/shared';
import { getApiErrorMessage } from '../../../lib/api-error-message';
import { useDeleteUrl } from '../hooks/use-delete-url';
import { ACTION_BUTTON_CLASS } from './link-action-styles';

/** Two-step delete, so a stray click cannot destroy a link that other people may be using. */
export function DeleteLinkControl({ url }: { url: UrlResource }) {
  const [isConfirming, setIsConfirming] = useState(false);
  const deleteUrl = useDeleteUrl();

  if (!isConfirming) {
    return (
      <button
        type="button"
        onClick={() => {
          setIsConfirming(true);
        }}
        aria-label={`Delete link ${url.shortCode}`}
        className={ACTION_BUTTON_CLASS}
      >
        Delete
      </button>
    );
  }

  return (
    <div
      role="group"
      aria-label={`Confirm deleting link ${url.shortCode}`}
      className="flex flex-wrap items-center gap-2"
    >
      <span className="text-sm text-stone-700">Delete permanently?</span>
      <button
        type="button"
        disabled={deleteUrl.isPending}
        onClick={() => {
          deleteUrl.mutate(url.id, {
            onError: () => {
              setIsConfirming(false);
            },
          });
        }}
        className="rounded-lg bg-red-700 px-3 py-1.5 text-sm font-medium text-white hover:bg-red-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-700 disabled:opacity-70"
      >
        {deleteUrl.isPending ? 'Deleting…' : 'Confirm delete'}
      </button>
      <button
        type="button"
        disabled={deleteUrl.isPending}
        onClick={() => {
          setIsConfirming(false);
        }}
        className={ACTION_BUTTON_CLASS}
      >
        Cancel
      </button>
      {deleteUrl.isError && (
        <span role="alert" className="text-sm text-red-700">
          {getApiErrorMessage(deleteUrl.error)}
        </span>
      )}
    </div>
  );
}
