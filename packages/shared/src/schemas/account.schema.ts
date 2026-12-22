import { z } from 'zod';
import { DISPLAY_NAME_MAX_LENGTH, PASSWORD_MAX_LENGTH } from '../constants/auth.constants';
import { emailSchema, newPasswordSchema } from './auth.schema';

const currentPasswordSchema = z
  .string()
  .min(1, 'Enter your current password')
  .max(PASSWORD_MAX_LENGTH);

/**
 * Partial profile update. A null displayName clears the name. Changing the email address
 * requires the current password, so a stolen session cannot silently take over an account.
 */
export const updateProfileSchema = z
  .object({
    displayName: z
      .string()
      .trim()
      .min(1, 'Enter a name')
      .max(
        DISPLAY_NAME_MAX_LENGTH,
        `Name must be at most ${String(DISPLAY_NAME_MAX_LENGTH)} characters`,
      )
      .nullable()
      .optional(),
    email: emailSchema.optional(),
    currentPassword: currentPasswordSchema.optional(),
  })
  .superRefine((update, context) => {
    if (update.displayName === undefined && update.email === undefined) {
      context.addIssue({
        code: 'custom',
        path: [],
        message: 'Provide at least one field to update',
      });
    }
    if (update.email !== undefined && update.currentPassword === undefined) {
      context.addIssue({
        code: 'custom',
        path: ['currentPassword'],
        message: 'Enter your current password to change your email',
      });
    }
  });

export const changePasswordSchema = z
  .object({
    currentPassword: currentPasswordSchema,
    newPassword: newPasswordSchema,
  })
  .refine((value) => value.newPassword !== value.currentPassword, {
    path: ['newPassword'],
    error: 'Choose a password different from your current one',
  });

export const deleteAccountSchema = z.object({
  password: z.string().min(1, 'Enter your password').max(PASSWORD_MAX_LENGTH),
});

/** A sign-in on some device. Never includes the token or its hash. */
export const sessionResourceSchema = z.object({
  id: z.uuid(),
  deviceLabel: z.string(),
  createdAt: z.string(),
  lastUsedAt: z.string(),
  expiresAt: z.string(),
  /** True for the session making this request. */
  isCurrent: z.boolean(),
});

export const sessionListResponseSchema = z.object({ data: z.array(sessionResourceSchema) });

export type UpdateProfileInput = z.infer<typeof updateProfileSchema>;
export type ChangePasswordInput = z.infer<typeof changePasswordSchema>;
export type DeleteAccountInput = z.infer<typeof deleteAccountSchema>;
export type SessionResource = z.infer<typeof sessionResourceSchema>;
export type SessionListResponse = z.infer<typeof sessionListResponseSchema>;
