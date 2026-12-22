import { useEffect, useState } from 'react';
import { useDebouncedValue } from '../../../hooks/use-debounced-value';
import { ShortenUrlForm } from '../../shorten-url/components/shorten-url-form';
import { useUrlListParams } from '../hooks/use-url-list-params';
import { LinkFilters } from './link-filters';
import { LinkList } from './link-list';
import { LinkSummaryCards } from './link-summary-cards';

const SEARCH_DEBOUNCE_MS = 300;

export function DashboardContent() {
  const { query, update } = useUrlListParams();
  const [searchText, setSearchText] = useState(query.q ?? '');
  const debouncedSearch = useDebouncedValue(searchText.trim(), SEARCH_DEBOUNCE_MS);
  const currentSearch = query.q ?? '';

  // Typing is debounced so the list is not refetched on every keystroke.
  useEffect(() => {
    if (debouncedSearch !== currentSearch) update({ q: debouncedSearch });
  }, [debouncedSearch, currentSearch, update]);

  function clearFilters() {
    setSearchText('');
    update({ q: '', status: '' });
  }

  return (
    <div className="space-y-8 pt-4">
      <h1 className="text-3xl font-bold tracking-tight">Your links</h1>

      <LinkSummaryCards />
      <ShortenUrlForm />

      <section
        aria-labelledby="all-links-heading"
        className="space-y-4 rounded-2xl border border-stone-200 bg-white p-5"
      >
        <h2 id="all-links-heading" className="text-base font-semibold">
          All links
        </h2>
        <LinkFilters
          search={searchText}
          onSearchChange={setSearchText}
          status={query.status ?? ''}
          onStatusChange={(status) => {
            update({ status });
          }}
          sort={`${query.sortBy ?? 'createdAt'}:${query.sortOrder ?? 'desc'}`}
          onSortChange={(sort) => {
            const [sortBy = 'createdAt', sortOrder = 'desc'] = sort.split(':');
            update({ sortBy, sortOrder });
          }}
        />
        <LinkList
          query={query}
          onPageChange={(page) => {
            update({ page });
          }}
          onClearFilters={clearFilters}
        />
      </section>
    </div>
  );
}
