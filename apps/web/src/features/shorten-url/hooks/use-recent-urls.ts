import { useQuery } from '@tanstack/react-query';
import { urlQueryKeys } from '../../../lib/query-keys';
import { fetchUrls } from '../../../services/urls.service';

const RECENT_LINKS_LIMIT = 5;

export function useRecentUrls() {
  return useQuery({
    queryKey: urlQueryKeys.recent(),
    queryFn: () => fetchUrls({ page: 1, pageSize: RECENT_LINKS_LIMIT }),
  });
}
