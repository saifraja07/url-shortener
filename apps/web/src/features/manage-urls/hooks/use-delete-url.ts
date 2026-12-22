import { useMutation, useQueryClient } from '@tanstack/react-query';
import { urlQueryKeys } from '../../../lib/query-keys';
import { deleteUrl } from '../../../services/urls.service';

export function useDeleteUrl() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: deleteUrl,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: urlQueryKeys.all }),
  });
}
