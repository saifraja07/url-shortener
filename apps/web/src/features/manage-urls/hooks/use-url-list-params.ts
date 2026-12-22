import { useSearchParams } from 'react-router-dom';
import { urlListQuerySchema, type UrlListQuery } from '@url-shortener/shared';
import type { UrlsQuery } from '../../../services/urls.service';

export const DASHBOARD_PAGE_SIZE = 10;

const DEFAULTS = { sortBy: 'createdAt', sortOrder: 'desc' } as const;

type ParamChanges = Partial<{
  q: string;
  status: string;
  sortBy: string;
  sortOrder: string;
  page: number;
}>;

/**
 * The dashboard's filters, sorting and page live in the URL, so views can be bookmarked, shared
 * and survive a reload. Anything invalid (e.g. a hand-edited URL) falls back to the defaults.
 */
export function useUrlListParams() {
  const [searchParams, setSearchParams] = useSearchParams();

  const parsed = urlListQuerySchema.safeParse(Object.fromEntries(searchParams));
  const values: UrlListQuery = parsed.success
    ? parsed.data
    : { page: 1, pageSize: DASHBOARD_PAGE_SIZE, q: undefined, ...DEFAULTS };

  const query: UrlsQuery = {
    page: values.page,
    pageSize: DASHBOARD_PAGE_SIZE,
    sortBy: values.sortBy,
    sortOrder: values.sortOrder,
    ...(values.q !== undefined && { q: values.q }),
    ...(values.status !== undefined && { status: values.status }),
  };

  function update(changes: ParamChanges) {
    const next = new URLSearchParams(searchParams);
    for (const [key, value] of Object.entries(changes)) {
      const isDefault =
        key === 'page'
          ? value === 1
          : value === '' || value === DEFAULTS[key as keyof typeof DEFAULTS];
      if (isDefault) next.delete(key);
      else next.set(key, String(value));
    }
    // Changing what is being listed always returns to the first page.
    if (Object.keys(changes).some((key) => key !== 'page')) next.delete('page');
    setSearchParams(next, { replace: true });
  }

  return { query, update };
}
