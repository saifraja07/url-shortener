import { useQueryClient } from '@tanstack/react-query';
import { useNavigate } from 'react-router-dom';
import type { AuthSuccessResponse } from '@url-shortener/shared';
import { authQueryKeys, urlQueryKeys } from '../../../lib/query-keys';

/** Shared success path for login and registration. */
export function useCompleteAuthentication() {
  const queryClient = useQueryClient();
  const navigate = useNavigate();

  return ({ data }: AuthSuccessResponse) => {
    // Kept in the query cache, not router state: navigation is a deferred transition, so a
    // signed-in redirect on the login page could otherwise win the race and lose the state.
    queryClient.setQueryData(authQueryKeys.claimNotice, data.claimedUrlCount);
    queryClient.setQueryData(authQueryKeys.currentUser, data.user);
    // Guest links may now belong to the account, so the cached list is stale.
    void queryClient.invalidateQueries({ queryKey: urlQueryKeys.all });
    void navigate('/', { replace: true });
  };
}
