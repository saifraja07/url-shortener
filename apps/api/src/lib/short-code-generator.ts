import { customAlphabet } from 'nanoid';
import { isReservedShortCode } from '@url-shortener/shared';

// URL-safe alphanumerics only: no '-' or '_' so codes never start or end awkwardly.
const SHORT_CODE_ALPHABET = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz';
export const GENERATED_SHORT_CODE_LENGTH = 7;

const nextRandomCode = customAlphabet(SHORT_CODE_ALPHABET, GENERATED_SHORT_CODE_LENGTH);

export function generateShortCode(): string {
  let shortCode = nextRandomCode();
  while (isReservedShortCode(shortCode)) {
    shortCode = nextRandomCode();
  }
  return shortCode;
}
