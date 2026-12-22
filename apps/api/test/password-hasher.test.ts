import { describe, expect, it } from 'vitest';
import { createPasswordHasher } from '../src/lib/password-hasher';

const fastHasher = createPasswordHasher({ memoryKiB: 8, iterations: 1, parallelism: 1 });

describe('password hasher', () => {
  it('uses OWASP Argon2id parameters by default and encodes them in the hash', async () => {
    const encoded = await createPasswordHasher().hash('correct horse battery staple');

    expect(encoded).toMatch(/^\$argon2id\$v=19\$m=19456,t=2,p=1\$[A-Za-z0-9+/]+\$[A-Za-z0-9+/]+$/);
  });

  it('verifies the right password and rejects a wrong one', async () => {
    const encoded = await fastHasher.hash('correct horse battery staple');

    expect(await fastHasher.verify('correct horse battery staple', encoded)).toBe(true);
    expect(await fastHasher.verify('Correct horse battery staple', encoded)).toBe(false);
    expect(await fastHasher.verify('', encoded)).toBe(false);
  });

  it('salts every hash, so equal passwords produce different hashes', async () => {
    const [first, second] = await Promise.all([fastHasher.hash('same'), fastHasher.hash('same')]);

    expect(first).not.toBe(second);
  });

  it('reads parameters from the stored hash, so old hashes survive a parameter change', async () => {
    const encodedWithOldParams = await fastHasher.hash('migrating-password');
    const stricterHasher = createPasswordHasher({ memoryKiB: 64, iterations: 2, parallelism: 1 });

    expect(await stricterHasher.verify('migrating-password', encodedWithOldParams)).toBe(true);
  });

  it.each([
    '',
    'plaintext',
    '$2b$10$abcdefghijklmnopqrstuuABCDEFGHIJKLMNOPQRSTUVWXYZ012',
    '$argon2id$v=19$m=8,t=1,p=1$$',
  ])('rejects the malformed stored hash %j instead of throwing', async (encoded) => {
    expect(await fastHasher.verify('anything', encoded)).toBe(false);
  });

  it('treats canonically equivalent Unicode passwords as equal (NFKC)', async () => {
    const encoded = await fastHasher.hash('caf\u00e9-password'); // precomposed é

    expect(await fastHasher.verify('cafe\u0301-password', encoded)).toBe(true); // e + combining accent
  });

  it('can burn a verification without a real account', async () => {
    await expect(fastHasher.verifyAgainstDummy('whatever')).resolves.toBeUndefined();
  });
});
