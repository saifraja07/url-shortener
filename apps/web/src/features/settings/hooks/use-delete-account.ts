import { useMutation, useQueryClient } from '@tanstack/react-query';
import { authQueryKeys } from '../../../lib/query-keys';
import { deleteAccount } from '../../../services/auth.service';

export function useDeleteAccount() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: deleteAccount,
    onSuccess: () => {
      // Nothing from the deleted account may linger in memory.
      queryClient.clear();
      queryClient.setQueryData(authQueryKeys.currentUser, null);
    },
  });
}
