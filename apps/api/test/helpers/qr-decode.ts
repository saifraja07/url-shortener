import jsQR from 'jsqr';
import { PNG } from 'pngjs';

export type Grid = boolean[][];

function gridToRgba(grid: Grid, scale: number) {
  const size = grid.length * scale;
  const data = new Uint8ClampedArray(size * size * 4);
  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      const isDark = grid[Math.floor(y / scale)]?.[Math.floor(x / scale)] ?? false;
      const offset = (y * size + x) * 4;
      const value = isDark ? 0 : 255;
      data.set([value, value, value, 255], offset);
    }
  }
  return { data, width: size, height: size };
}

/** Decodes a square grid of modules (quiet zone included) with a real QR decoder. */
export function decodeGrid(grid: Grid, scale = 6): string | undefined {
  const { data, width, height } = gridToRgba(grid, scale);
  return jsQR(data, width, height)?.data;
}

/** Rebuilds the full grid (quiet zone included) from the SVG's viewBox and path. */
export function parseSvgGrid(svg: string): Grid {
  const total = Number(/viewBox="0 0 (\d+) \d+"/.exec(svg)?.[1]);
  const grid: Grid = Array.from({ length: total }, () =>
    Array.from({ length: total }, () => false),
  );
  for (const [, x, y, run] of svg.matchAll(/M(\d+) (\d+)h(\d+)v1h-\d+z/g)) {
    for (let offset = 0; offset < Number(run); offset += 1) {
      const row = grid[Number(y)];
      if (row) row[Number(x) + offset] = true;
    }
  }
  return grid;
}

export function decodeSvg(svg: string): string | undefined {
  return decodeGrid(parseSvgGrid(svg));
}

// @cloudflare/workers-types declares the global `Buffer` as `any`, hiding Node's real type. This
// local type restores just what is needed: building the Node Buffer that pngjs requires.
const NodeBuffer = Buffer as unknown as {
  from: (data: Uint8Array) => Parameters<typeof PNG.sync.read>[0];
};

export function readPng(bytes: Uint8Array) {
  // pngjs is an independent decoder: it verifies every chunk's CRC, so a malformed file throws.
  return PNG.sync.read(NodeBuffer.from(bytes));
}

export function decodePng(bytes: Uint8Array): string | undefined {
  const { data, width, height } = readPng(bytes);
  return jsQR(new Uint8ClampedArray(data), width, height)?.data;
}
