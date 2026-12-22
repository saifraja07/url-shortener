import { useMutation, useQueryClient } from '@tanstack/react-query';
import { authQueryKeys, urlQueryKeys } from '../../../lib/query-keys';
import { revokeOtherSessions, revokeSession } from '../../../services/auth.service';

export function useRevokeSession() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ id }: { id: string; isCurrent: boolean }) => revokeSession(id),
    onSuccess: (_data, { isCurrent }) => {
      if (isCurrent) {
        // Revoking your own session is signing out: drop the user and anything private.
        queryClient.setQueryData(authQueryKeys.currentUser, null);
        queryClient.removeQueries({ queryKey: urlQueryKeys.all });
        return undefined;
      }
      return queryClient.invalidateQueries({ queryKey: authQueryKeys.sessions });
    },
  });
}

export function useRevokeOtherSessions() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: revokeOtherSessions,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: authQueryKeys.sessions }),
  });
}
