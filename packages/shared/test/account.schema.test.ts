import { describe, expect, it } from 'vitest';
import {
  changePasswordSchema,
  deleteAccountSchema,
  updateProfileSchema,
} from '../src/schemas/account.schema';

const PASSWORD = 'correct-horse-battery';

describe('updateProfileSchema', () => {
  it('accepts a name change on its own and trims it', () => {
    expect(updateProfileSchema.parse({ displayName: '  Ada  ' })).toEqual({ displayName: 'Ada' });
  });

  it('uses null to clear the name', () => {
    expect(updateProfileSchema.parse({ displayName: null })).toEqual({ displayName: null });
  });

  it.each([{}, { currentPassword: PASSWORD }, { unknown: true }])(
    'rejects an update that changes nothing: %j',
    (body) => {
      expect(updateProfileSchema.safeParse(body).success).toBe(false);
    },
  );

  it('requires the current password to change the email, and normalises the new one', () => {
    const without = updateProfileSchema.safeParse({ email: 'new@example.com' });
    expect(without.success).toBe(false);
    expect(without.error?.issues[0]?.path).toEqual(['currentPassword']);

    const parsed = updateProfileSchema.parse({
      email: ' New@Example.COM ',
      currentPassword: PASSWORD,
    });
    expect(parsed.email).toBe('new@example.com');
  });

  it.each([
    { displayName: '' },
    { displayName: '   ' },
    { displayName: 'x'.repeat(61) },
    { email: 'nope', currentPassword: PASSWORD },
  ])('rejects %j', (body) => {
    expect(updateProfileSchema.safeParse(body).success).toBe(false);
  });
});

describe('changePasswordSchema', () => {
  it('accepts a valid change', () => {
    expect(
      changePasswordSchema.safeParse({ currentPassword: 'old-password', newPassword: PASSWORD })
        .success,
    ).toBe(true);
  });

  it('enforces the password policy on the new password only', () => {
    expect(
      changePasswordSchema.safeParse({ currentPassword: 'x', newPassword: 'short' }).success,
    ).toBe(false);
    expect(
      changePasswordSchema.safeParse({ currentPassword: 'x', newPassword: 'a'.repeat(129) })
        .success,
    ).toBe(false);
  });

  it('rejects reusing the current password, pointing at the new-password field', () => {
    const result = changePasswordSchema.safeParse({
      currentPassword: PASSWORD,
      newPassword: PASSWORD,
    });

    expect(result.success).toBe(false);
    expect(result.error?.issues[0]?.path).toEqual(['newPassword']);
  });

  it('requires the current password', () => {
    expect(
      changePasswordSchema.safeParse({ currentPassword: '', newPassword: PASSWORD }).success,
    ).toBe(false);
  });
});

describe('deleteAccountSchema', () => {
  it('needs a password', () => {
    expect(deleteAccountSchema.safeParse({ password: PASSWORD }).success).toBe(true);
    expect(deleteAccountSchema.safeParse({ password: '' }).success).toBe(false);
    expect(deleteAccountSchema.safeParse({}).success).toBe(false);
  });
});
