import { useQuery } from '@tanstack/react-query';
import { urlQueryKeys } from '../../../lib/query-keys';
import { fetchUrlSummary } from '../../../services/urls.service';

export function useUrlSummary() {
  return useQuery({ queryKey: urlQueryKeys.summary(), queryFn: fetchUrlSummary });
}
