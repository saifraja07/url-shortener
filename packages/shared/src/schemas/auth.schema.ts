import { z } from 'zod';
import {
  DISPLAY_NAME_MAX_LENGTH,
  EMAIL_MAX_LENGTH,
  PASSWORD_MAX_LENGTH,
  PASSWORD_MIN_LENGTH,
} from '../constants/auth.constants';

/** Emails are normalised here so every consumer stores and compares the same form. */
export const emailSchema = z
  .string()
  .trim()
  .toLowerCase()
  .min(1, 'Enter your email address')
  .max(EMAIL_MAX_LENGTH, 'Email address is too long')
  .pipe(z.email('Enter a valid email address'));

export const newPasswordSchema = z
  .string()
  .min(PASSWORD_MIN_LENGTH, `Password must be at least ${String(PASSWORD_MIN_LENGTH)} characters`)
  .max(PASSWORD_MAX_LENGTH, `Password must be at most ${String(PASSWORD_MAX_LENGTH)} characters`);

export const registerSchema = z.object({
  email: emailSchema,
  password: newPasswordSchema,
  displayName: z
    .string()
    .trim()
    .min(1, 'Enter a name')
    .max(
      DISPLAY_NAME_MAX_LENGTH,
      `Name must be at most ${String(DISPLAY_NAME_MAX_LENGTH)} characters`,
    )
    .optional(),
});

/** Login deliberately does not re-apply the password policy: it only needs a value to check. */
export const loginSchema = z.object({
  email: emailSchema,
  password: z.string().min(1, 'Enter your password').max(PASSWORD_MAX_LENGTH),
});

export const authUserSchema = z.object({
  id: z.uuid(),
  email: z.string(),
  displayName: z.string().nullable(),
  createdAt: z.string(),
});

export const authSuccessResponseSchema = z.object({
  data: z.object({
    user: authUserSchema,
    /** Guest links moved into the account by this request (0 when there was nothing to claim). */
    claimedUrlCount: z.number().int().min(0),
  }),
});

export const currentUserResponseSchema = z.object({ data: z.object({ user: authUserSchema }) });

export type RegisterInput = z.infer<typeof registerSchema>;
export type LoginInput = z.infer<typeof loginSchema>;
export type AuthUser = z.infer<typeof authUserSchema>;
export type AuthSuccessResponse = z.infer<typeof authSuccessResponseSchema>;
export type CurrentUserResponse = z.infer<typeof currentUserResponseSchema>;
