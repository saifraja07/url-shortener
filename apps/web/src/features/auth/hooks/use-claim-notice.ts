import { useQuery, useQueryClient } from '@tanstack/react-query';
import { authQueryKeys } from '../../../lib/query-keys';

/** How many guest links the last login or registration moved into the account (0 = none/dismissed). */
export function useClaimNotice() {
  const queryClient = useQueryClient();
  const { data } = useQuery({
    queryKey: authQueryKeys.claimNotice,
    queryFn: () => 0,
    staleTime: Infinity,
    gcTime: Infinity,
  });

  return {
    claimedUrlCount: data ?? 0,
    dismiss: () => {
      queryClient.setQueryData(authQueryKeys.claimNotice, 0);
    },
  };
}
