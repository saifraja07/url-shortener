import { useMutation } from '@tanstack/react-query';
import { registerAccount } from '../../../services/auth.service';

export function useRegister() {
  return useMutation({ mutationFn: registerAccount });
}
