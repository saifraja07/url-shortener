import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { urlQueryKeys } from '../../../lib/query-keys';
import { fetchUrls, type UrlsQuery } from '../../../services/urls.service';

export function useUrlList(query: UrlsQuery) {
  return useQuery({
    queryKey: urlQueryKeys.list(query),
    queryFn: () => fetchUrls(query),
    // Keep showing the previous page while the next one loads, so filtering doesn't flash.
    placeholderData: keepPreviousData,
  });
}
