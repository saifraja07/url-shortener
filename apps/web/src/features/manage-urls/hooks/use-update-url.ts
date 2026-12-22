import { useMutation, useQueryClient } from '@tanstack/react-query';
import type { UpdateUrlInput } from '@url-shortener/shared';
import { urlQueryKeys } from '../../../lib/query-keys';
import { updateUrl } from '../../../services/urls.service';

export function useUpdateUrl() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ id, input }: { id: string; input: UpdateUrlInput }) => updateUrl(id, input),
    // Lists, the summary and the recent links all depend on a link's state.
    onSuccess: () => queryClient.invalidateQueries({ queryKey: urlQueryKeys.all }),
  });
}
