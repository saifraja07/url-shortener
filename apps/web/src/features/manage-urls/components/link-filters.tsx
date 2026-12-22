import { useId } from 'react';
import { URL_STATUSES } from '@url-shortener/shared';

const SORT_OPTIONS = [
  { value: 'createdAt:desc', label: 'Newest first' },
  { value: 'createdAt:asc', label: 'Oldest first' },
  { value: 'originalUrl:asc', label: 'Destination A–Z' },
  { value: 'originalUrl:desc', label: 'Destination Z–A' },
] as const;

const CONTROL_CLASS =
  'mt-1 block w-full rounded-xl border border-stone-300 bg-white px-3 py-2.5 text-base text-stone-900 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-teal-700';

interface LinkFiltersProps {
  search: string;
  onSearchChange: (value: string) => void;
  status: string;
  onStatusChange: (value: string) => void;
  sort: string;
  onSortChange: (value: string) => void;
}

export function LinkFilters(props: LinkFiltersProps) {
  const searchId = useId();
  const statusId = useId();
  const sortId = useId();

  return (
    <div className="grid gap-3 sm:grid-cols-[2fr_1fr_1fr]">
      <div>
        <label htmlFor={searchId} className="block text-sm font-medium text-stone-800">
          Search links
        </label>
        <input
          id={searchId}
          type="search"
          value={props.search}
          placeholder="Search by URL or short code"
          autoComplete="off"
          onChange={(event) => {
            props.onSearchChange(event.target.value);
          }}
          className={CONTROL_CLASS}
        />
      </div>
      <div>
        <label htmlFor={statusId} className="block text-sm font-medium text-stone-800">
          Status
        </label>
        <select
          id={statusId}
          value={props.status}
          onChange={(event) => {
            props.onStatusChange(event.target.value);
          }}
          className={CONTROL_CLASS}
        >
          <option value="">All statuses</option>
          {URL_STATUSES.map((status) => (
            <option key={status} value={status}>
              {status.charAt(0).toUpperCase() + status.slice(1)}
            </option>
          ))}
        </select>
      </div>
      <div>
        <label htmlFor={sortId} className="block text-sm font-medium text-stone-800">
          Sort by
        </label>
        <select
          id={sortId}
          value={props.sort}
          onChange={(event) => {
            props.onSortChange(event.target.value);
          }}
          className={CONTROL_CLASS}
        >
          {SORT_OPTIONS.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>
      </div>
    </div>
  );
}
