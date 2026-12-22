import { useQuery } from '@tanstack/react-query';
import { authQueryKeys } from '../../../lib/query-keys';
import { fetchSessions } from '../../../services/auth.service';

export function useSessions() {
  return useQuery({ queryKey: authQueryKeys.sessions, queryFn: fetchSessions });
}
