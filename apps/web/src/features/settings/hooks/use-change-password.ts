import { useMutation, useQueryClient } from '@tanstack/react-query';
import { authQueryKeys } from '../../../lib/query-keys';
import { changePassword } from '../../../services/auth.service';

export function useChangePassword() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: changePassword,
    // Changing the password signs out the other devices, so the session list is stale.
    onSuccess: () => queryClient.invalidateQueries({ queryKey: authQueryKeys.sessions }),
  });
}
