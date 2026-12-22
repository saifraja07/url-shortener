import { useQuery } from '@tanstack/react-query';
import { authQueryKeys } from '../../../lib/query-keys';
import { fetchCurrentUser } from '../../../services/auth.service';

export function useCurrentUser() {
  return useQuery({
    queryKey: authQueryKeys.currentUser,
    queryFn: fetchCurrentUser,
    staleTime: 60_000,
  });
}
