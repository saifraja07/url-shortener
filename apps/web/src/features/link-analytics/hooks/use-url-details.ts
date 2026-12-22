import { useQuery } from '@tanstack/react-query';
import { urlQueryKeys } from '../../../lib/query-keys';
import { fetchUrl } from '../../../services/urls.service';

export function useUrlDetails(id: string) {
  return useQuery({ queryKey: urlQueryKeys.detail(id), queryFn: () => fetchUrl(id) });
}
