import { Link } from 'react-router-dom';
import { PaginationControls } from '../../../components/pagination-controls';
import type { UrlsQuery } from '../../../services/urls.service';
import { AUTH_LINK_CLASS } from '../../auth/components/auth-card';
import { useUrlList } from '../hooks/use-url-list';
import { LinkCard } from './link-card';
import { ACTION_BUTTON_CLASS } from './link-action-styles';

interface LinkListProps {
  query: UrlsQuery;
  onPageChange: (page: number) => void;
  onClearFilters: () => void;
}

export function LinkList({ query, onPageChange, onClearFilters }: LinkListProps) {
  const list = useUrlList(query);

  if (list.isPending) {
    return (
      <p role="status" className="py-8 text-center text-sm text-stone-500">
        Loading your links…
      </p>
    );
  }

  if (list.isError) {
    return (
      <div
        role="alert"
        className="flex items-center justify-between gap-3 py-6 text-sm text-red-700"
      >
        <span>We couldn&rsquo;t load your links.</span>
        <button type="button" onClick={() => void list.refetch()} className={ACTION_BUTTON_CLASS}>
          Try again
        </button>
      </div>
    );
  }

  const { data: links, pagination } = list.data;
  const hasFilters = query.q !== undefined || query.status !== undefined;

  if (pagination.totalItems === 0) {
    return hasFilters ? (
      <div className="space-y-3 py-10 text-center">
        <p className="text-stone-700">No links match your filters.</p>
        <button type="button" onClick={onClearFilters} className={ACTION_BUTTON_CLASS}>
          Clear filters
        </button>
      </div>
    ) : (
      <div className="space-y-2 py-10 text-center">
        <p className="text-stone-700">You haven&rsquo;t created any links yet.</p>
        <Link to="/" className={AUTH_LINK_CLASS}>
          Shorten your first link
        </Link>
      </div>
    );
  }

  if (links.length === 0) {
    // E.g. the last link on the final page was deleted.
    return (
      <div className="space-y-3 py-10 text-center">
        <p className="text-stone-700">There are no links on this page.</p>
        <button
          type="button"
          onClick={() => {
            onPageChange(1);
          }}
          className={ACTION_BUTTON_CLASS}
        >
          Go to the first page
        </button>
      </div>
    );
  }

  return (
    <div aria-busy={list.isPlaceholderData}>
      <ul className="divide-y divide-stone-100">
        {links.map((url) => (
          <LinkCard key={url.id} url={url} />
        ))}
      </ul>
      <PaginationControls
        page={pagination.page}
        totalPages={pagination.totalPages}
        totalItems={pagination.totalItems}
        onPageChange={onPageChange}
      />
    </div>
  );
}
