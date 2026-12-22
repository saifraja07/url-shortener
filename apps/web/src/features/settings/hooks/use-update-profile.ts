import { useMutation, useQueryClient } from '@tanstack/react-query';
import { authQueryKeys } from '../../../lib/query-keys';
import { updateProfile } from '../../../services/auth.service';

export function useUpdateProfile() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: updateProfile,
    // The header and every other consumer read the user from this cache entry.
    onSuccess: (user) => {
      queryClient.setQueryData(authQueryKeys.currentUser, user);
    },
  });
}
