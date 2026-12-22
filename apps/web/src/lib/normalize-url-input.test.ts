import { describe, expect, it } from 'vitest';
import { normalizeUrlInput } from './normalize-url-input';

describe('normalizeUrlInput', () => {
  it.each([
    ['example.com', 'https://example.com'],
    ['  example.com/page?x=1  ', 'https://example.com/page?x=1'],
    ['www.example.com', 'https://www.example.com'],
  ])('adds https:// to %j', (input, expected) => {
    expect(normalizeUrlInput(input)).toBe(expected);
  });

  it.each([
    'https://example.com',
    'http://example.com',
    'javascript:alert(1)',
    'ftp://example.com',
    'data:text/html,hi',
    '//example.com',
    '',
  ])('leaves %j untouched so validation decides', (input) => {
    expect(normalizeUrlInput(input)).toBe(input);
  });
});
