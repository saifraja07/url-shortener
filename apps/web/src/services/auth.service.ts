import {
  ERROR_CODES,
  authSuccessResponseSchema,
  currentUserResponseSchema,
  sessionListResponseSchema,
  type AuthUser,
  type ChangePasswordInput,
  type DeleteAccountInput,
  type LoginInput,
  type RegisterInput,
  type UpdateProfileInput,
} from '@url-shortener/shared';
import { z } from 'zod';
import { ApiRequestError, apiRequest } from './api-client';

export function registerAccount(input: RegisterInput) {
  return apiRequest({
    method: 'POST',
    path: '/auth/register',
    schema: authSuccessResponseSchema,
    body: input,
  });
}

export function loginAccount(input: LoginInput) {
  return apiRequest({
    method: 'POST',
    path: '/auth/login',
    schema: authSuccessResponseSchema,
    body: input,
  });
}

export async function logoutAccount(): Promise<void> {
  // The API answers 204 No Content, which the client reads as a null body.
  await apiRequest({ method: 'POST', path: '/auth/logout', schema: z.null(), body: {} });
}

/** Resolves to null for visitors who are not signed in, which is a normal state, not an error. */
export async function fetchCurrentUser(): Promise<AuthUser | null> {
  try {
    const response = await apiRequest({
      method: 'GET',
      path: '/auth/me',
      schema: currentUserResponseSchema,
    });
    return response.data.user;
  } catch (error) {
    if (error instanceof ApiRequestError && error.code === ERROR_CODES.UNAUTHENTICATED) {
      return null;
    }
    throw error;
  }
}

export async function updateProfile(input: UpdateProfileInput): Promise<AuthUser> {
  const response = await apiRequest({
    method: 'PATCH',
    path: '/users/me',
    schema: currentUserResponseSchema,
    body: input,
  });
  return response.data.user;
}

export async function changePassword(input: ChangePasswordInput): Promise<void> {
  await apiRequest({ method: 'POST', path: '/users/me/password', schema: z.null(), body: input });
}

export async function deleteAccount(input: DeleteAccountInput): Promise<void> {
  await apiRequest({ method: 'DELETE', path: '/users/me', schema: z.null(), body: input });
}

export async function fetchSessions() {
  const response = await apiRequest({
    method: 'GET',
    path: '/auth/sessions',
    schema: sessionListResponseSchema,
  });
  return response.data;
}

export async function revokeSession(id: string): Promise<void> {
  await apiRequest({ method: 'DELETE', path: `/auth/sessions/${id}`, schema: z.null() });
}

export async function revokeOtherSessions(): Promise<void> {
  await apiRequest({ method: 'DELETE', path: '/auth/sessions', schema: z.null() });
}
