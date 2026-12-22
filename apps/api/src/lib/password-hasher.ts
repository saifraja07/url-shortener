import { argon2idAsync } from '@noble/hashes/argon2.js';

export interface Argon2Params {
  memoryKiB: number;
  iterations: number;
  parallelism: number;
}

/**
 * OWASP-recommended Argon2id parameters (m=19 MiB, t=2, p=1). Pure JavaScript is used because
 * WebAssembly implementations (e.g. hash-wasm) are blocked by the Workers runtime, which
 * refuses to compile WASM at runtime. Parameters are stored inside each hash so they can be
 * raised later without invalidating existing passwords.
 */
export const DEFAULT_ARGON2_PARAMS: Argon2Params = {
  memoryKiB: 19_456,
  iterations: 2,
  parallelism: 1,
};

export interface PasswordHasher {
  hash: (password: string) => Promise<string>;
  verify: (password: string, encodedHash: string) => Promise<boolean>;
  /**
   * Spends exactly one key derivation (the cost of a real verification) so that logins for
   * unknown accounts take the same time as logins with a wrong password, even on a cold start.
   */
  verifyAgainstDummy: (password: string) => Promise<void>;
}

const SALT_BYTES = 16;
const DUMMY_SALT = new Uint8Array(SALT_BYTES).fill(1);
const HASH_BYTES = 32;
const ENCODED_HASH_PATTERN =
  /^\$argon2id\$v=19\$m=(\d+),t=(\d+),p=(\d+)\$([A-Za-z0-9+/]+)\$([A-Za-z0-9+/]+)$/;

function encodeBase64(bytes: Uint8Array): string {
  return btoa(String.fromCharCode(...bytes)).replaceAll('=', '');
}

function decodeBase64(value: string): Uint8Array {
  const padded = value + '='.repeat((4 - (value.length % 4)) % 4);
  return Uint8Array.from(atob(padded), (character) => character.charCodeAt(0));
}

function constantTimeEqual(left: Uint8Array, right: Uint8Array): boolean {
  if (left.length !== right.length) return false;
  let difference = 0;
  left.forEach((byte, index) => {
    difference |= byte ^ (right[index] ?? 0);
  });
  return difference === 0;
}

function deriveKey(password: string, salt: Uint8Array, params: Argon2Params, length: number) {
  return argon2idAsync(password.normalize('NFKC'), salt, {
    m: params.memoryKiB,
    t: params.iterations,
    p: params.parallelism,
    dkLen: length,
  });
}

/** Produces PHC-format strings: $argon2id$v=19$m=..,t=..,p=..$<salt>$<hash>. */
export function createPasswordHasher(params: Argon2Params = DEFAULT_ARGON2_PARAMS): PasswordHasher {
  async function hash(password: string): Promise<string> {
    const salt = crypto.getRandomValues(new Uint8Array(SALT_BYTES));
    const key = await deriveKey(password, salt, params, HASH_BYTES);
    const { memoryKiB, iterations, parallelism } = params;
    return `$argon2id$v=19$m=${String(memoryKiB)},t=${String(iterations)},p=${String(parallelism)}$${encodeBase64(salt)}$${encodeBase64(key)}`;
  }

  async function verify(password: string, encodedHash: string): Promise<boolean> {
    const match = ENCODED_HASH_PATTERN.exec(encodedHash);
    if (!match) return false;

    const [, memory, iterations, parallelism, salt, expected] = match;
    if (!memory || !iterations || !parallelism || !salt || !expected) return false;

    const expectedKey = decodeBase64(expected);
    const actualKey = await deriveKey(
      password,
      decodeBase64(salt),
      {
        memoryKiB: Number(memory),
        iterations: Number(iterations),
        parallelism: Number(parallelism),
      },
      expectedKey.length,
    );
    return constantTimeEqual(actualKey, expectedKey);
  }

  async function verifyAgainstDummy(password: string): Promise<void> {
    await deriveKey(password, DUMMY_SALT, params, HASH_BYTES);
  }

  return { hash, verify, verifyAgainstDummy };
}
