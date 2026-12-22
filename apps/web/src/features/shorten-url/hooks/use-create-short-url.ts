import { useMutation, useQueryClient } from '@tanstack/react-query';
import { urlQueryKeys } from '../../../lib/query-keys';
import { createShortUrl } from '../../../services/urls.service';

export function useCreateShortUrl() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: createShortUrl,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: urlQueryKeys.all }),
  });
}
