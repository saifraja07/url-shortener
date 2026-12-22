import { useMutation, useQueryClient } from '@tanstack/react-query';
import { authQueryKeys, urlQueryKeys } from '../../../lib/query-keys';
import { logoutAccount } from '../../../services/auth.service';

export function useLogout() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: logoutAccount,
    onSuccess: () => {
      queryClient.setQueryData(authQueryKeys.currentUser, null);
      // Private links must not linger in memory after signing out.
      queryClient.removeQueries({ queryKey: urlQueryKeys.all });
    },
  });
}
