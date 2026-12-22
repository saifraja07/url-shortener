import { describe, expect, it } from 'vitest';
import { loginSchema, registerSchema } from '../src/schemas/auth.schema';

const VALID_PASSWORD = 'correct-horse-battery';

describe('registerSchema', () => {
  it('trims and lowercases the email', () => {
    const parsed = registerSchema.parse({ email: '  Ada@Example.COM ', password: VALID_PASSWORD });
    expect(parsed.email).toBe('ada@example.com');
  });

  it.each(['', 'not-an-email', 'a@', '@example.com', `${'a'.repeat(250)}@example.com`])(
    'rejects the email %j',
    (email) => {
      expect(registerSchema.safeParse({ email, password: VALID_PASSWORD }).success).toBe(false);
    },
  );

  it('enforces password length bounds without composition rules', () => {
    const base = { email: 'ada@example.com' };
    expect(registerSchema.safeParse({ ...base, password: 'short' }).success).toBe(false);
    expect(registerSchema.safeParse({ ...base, password: 'a'.repeat(129) }).success).toBe(false);
    expect(registerSchema.safeParse({ ...base, password: 'aaaaaaaaaa' }).success).toBe(true);
    expect(registerSchema.safeParse({ ...base, password: 'a'.repeat(128) }).success).toBe(true);
  });

  it('treats the display name as optional but bounded', () => {
    const base = { email: 'ada@example.com', password: VALID_PASSWORD };
    expect(registerSchema.safeParse(base).success).toBe(true);
    expect(registerSchema.safeParse({ ...base, displayName: '   ' }).success).toBe(false);
    expect(registerSchema.safeParse({ ...base, displayName: 'x'.repeat(61) }).success).toBe(false);
    expect(registerSchema.parse({ ...base, displayName: ' Ada ' }).displayName).toBe('Ada');
  });
});

describe('loginSchema', () => {
  it('accepts any non-empty password so old, weaker passwords can still log in', () => {
    expect(loginSchema.safeParse({ email: 'ada@example.com', password: 'x' }).success).toBe(true);
  });

  it('rejects an empty password', () => {
    expect(loginSchema.safeParse({ email: 'ada@example.com', password: '' }).success).toBe(false);
  });
});
