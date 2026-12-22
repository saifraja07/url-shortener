import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { urlQueryKeys } from '../../../lib/query-keys';
import { fetchUrlAnalytics } from '../../../services/urls.service';

export function useUrlAnalytics(id: string, days: number) {
  return useQuery({
    queryKey: urlQueryKeys.analytics(id, days),
    queryFn: () => fetchUrlAnalytics(id, days),
    // Keep the previous range on screen while a new one loads, so switching doesn't flash.
    placeholderData: keepPreviousData,
  });
}
