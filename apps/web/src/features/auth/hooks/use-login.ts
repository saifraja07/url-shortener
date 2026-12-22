import { useMutation } from '@tanstack/react-query';
import { loginAccount } from '../../../services/auth.service';

export function useLogin() {
  return useMutation({ mutationFn: loginAccount });
}
