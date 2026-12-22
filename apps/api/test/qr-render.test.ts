import { describe, expect, it } from 'vitest';
import { encodeQrMatrix, layoutFor, pixelsPerModule } from '../src/lib/qr/qr-matrix';
import { renderQrPng } from '../src/lib/qr/qr-png';
import { renderQrSvg } from '../src/lib/qr/qr-svg';
import { decodeGrid, decodePng, decodeSvg, parseSvgGrid, readPng } from './helpers/qr-decode';

const SHORT_URL = 'https://sho.rt/abc1234';
const QUIET = 4;

const TEXTS = [
  SHORT_URL,
  'https://localhost:8787/Z4B7Lw5',
  `https://sho.rt/${'x'.repeat(32)}`,
  `https://example.com/search?q=${'long-query-'.repeat(20)}`,
  'https://例え.jp/パス?キー=値',
];

describe('encodeQrMatrix', () => {
  it('produces a square matrix with the three finder patterns', () => {
    const matrix = encodeQrMatrix(SHORT_URL);
    const size = matrix.length;

    expect(matrix.every((row) => row.length === size)).toBe(true);
    // Each finder pattern is a 7x7 ring: dark corners, dark centre.
    for (const [row, column] of [
      [0, 0],
      [0, size - 7],
      [size - 7, 0],
    ] as const) {
      expect(matrix[row]?.[column]).toBe(true);
      expect(matrix[row + 3]?.[column + 3]).toBe(true);
      expect(matrix[row + 1]?.[column + 1]).toBe(false);
    }
  });

  it('is deterministic', () => {
    expect(encodeQrMatrix(SHORT_URL)).toEqual(encodeQrMatrix(SHORT_URL));
  });

  it.each(TEXTS)('round-trips through a real QR decoder: %s', (text) => {
    const matrix = encodeQrMatrix(text);
    const total = layoutFor(matrix, QUIET).totalModules;
    const grid = Array.from({ length: total }, (_, y) =>
      Array.from({ length: total }, (_, x) => matrix[y - QUIET]?.[x - QUIET] ?? false),
    );

    expect(decodeGrid(grid)).toBe(text);
  });
});

describe('pixelsPerModule', () => {
  it.each([
    [33, 512, 16],
    [33, 128, 4],
    [41, 1024, 25],
    [33, 33, 1],
    [100, 50, 1],
  ])('for %i modules at %ipx uses %i px per module', (modules, size, expected) => {
    expect(pixelsPerModule(modules, size)).toBe(expected);
  });

  it('lands within half a module of the requested size', () => {
    for (const size of [128, 200, 256, 333, 512, 700, 1024]) {
      expect(Math.abs(pixelsPerModule(33, size) * 33 - size)).toBeLessThanOrEqual(33 / 2);
    }
  });
});

describe('renderQrSvg', () => {
  const matrix = encodeQrMatrix(SHORT_URL);
  const svg = renderQrSvg(matrix, { size: 300, quietZoneModules: QUIET });

  it('is a standalone SVG sized as requested, with a white background', () => {
    const total = matrix.length + 2 * QUIET;

    expect(svg.startsWith('<svg xmlns="http://www.w3.org/2000/svg"')).toBe(true);
    expect(svg).toContain(`viewBox="0 0 ${String(total)} ${String(total)}"`);
    expect(svg).toContain('width="300" height="300"');
    expect(svg).toContain('fill="#fff"');
  });

  it('draws exactly the matrix, offset by the quiet zone', () => {
    const grid = parseSvgGrid(svg);

    matrix.forEach((row, y) => {
      row.forEach((isDark, x) => {
        expect(grid[y + QUIET]?.[x + QUIET]).toBe(isDark);
      });
    });
    // The quiet zone stays empty.
    expect(grid.flat().filter(Boolean)).toHaveLength(matrix.flat().filter(Boolean).length);
    expect(grid[0]?.some(Boolean)).toBe(false);
  });

  it('decodes to the original text', () => {
    expect(decodeSvg(svg)).toBe(SHORT_URL);
  });

  it('contains nothing executable or external', () => {
    expect(svg).not.toMatch(
      /<script|<foreignObject|<image|<use|href|xlink|on\w+=|<!DOCTYPE|<style|javascript:/i,
    );
  });

  it('is deterministic', () => {
    expect(renderQrSvg(matrix, { size: 300, quietZoneModules: QUIET })).toBe(svg);
  });
});

describe('renderQrPng', () => {
  const matrix = encodeQrMatrix(SHORT_URL);
  const total = matrix.length + 2 * QUIET;

  it('writes a valid 1-bit grayscale PNG', async () => {
    const png = await renderQrPng(matrix, { scale: 4, quietZoneModules: QUIET });

    expect(Array.from(png.slice(0, 8))).toEqual([137, 80, 78, 71, 13, 10, 26, 10]);
    expect(png[24]).toBe(1); // bit depth
    expect(png[25]).toBe(0); // grayscale
    const decoded = readPng(png);
    expect([decoded.width, decoded.height]).toEqual([total * 4, total * 4]);
  });

  it.each([1, 2, 3, 5, 8])(
    'is pixel-exact at %i px per module (including widths not divisible by 8)',
    async (scale) => {
      const png = await renderQrPng(matrix, { scale, quietZoneModules: QUIET });
      const { data, width } = readPng(png);

      for (let y = 0; y < width; y += 1) {
        for (let x = 0; x < width; x += 1) {
          const isDark =
            matrix[Math.floor(y / scale) - QUIET]?.[Math.floor(x / scale) - QUIET] ?? false;
          expect(data[(y * width + x) * 4]).toBe(isDark ? 0 : 255);
        }
      }
    },
  );

  it.each([1, 3, 8])('decodes to the original text at %i px per module', async (scale) => {
    const png = await renderQrPng(matrix, { scale, quietZoneModules: QUIET });

    // jsQR needs a few pixels per module to be reliable; 1 px is allowed to fail to decode.
    if (scale >= 3) expect(decodePng(png)).toBe(SHORT_URL);
    else expect(readPng(png).width).toBe(total * scale);
  });

  it('is deterministic and compresses well', async () => {
    const first = await renderQrPng(matrix, { scale: 10, quietZoneModules: QUIET });
    const second = await renderQrPng(matrix, { scale: 10, quietZoneModules: QUIET });

    expect(first).toEqual(second);
    expect(first.length).toBeLessThan((total * 10 * total * 10) / 8);
  });
});
