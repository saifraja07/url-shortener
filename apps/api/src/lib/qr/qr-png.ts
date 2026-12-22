import { layoutFor, type QrMatrix } from './qr-matrix';

export interface QrPngOptions {
  /** Whole pixels per module. */
  scale: number;
  quietZoneModules: number;
}

const PNG_SIGNATURE = Uint8Array.of(137, 80, 78, 71, 13, 10, 26, 10);
const BIT_DEPTH_1 = 1;
const COLOR_TYPE_GRAYSCALE = 0;

const CRC_TABLE = Array.from({ length: 256 }, (_, index) => {
  let value = index;
  for (let bit = 0; bit < 8; bit += 1) {
    value = value & 1 ? 0xedb88320 ^ (value >>> 1) : value >>> 1;
  }
  return value >>> 0;
});

function crc32(bytes: Uint8Array): number {
  let crc = 0xffffffff;
  for (const byte of bytes) crc = (CRC_TABLE[(crc ^ byte) & 0xff] ?? 0) ^ (crc >>> 8);
  return (crc ^ 0xffffffff) >>> 0;
}

function toBytes(value: number): Uint8Array {
  return Uint8Array.of(
    (value >>> 24) & 0xff,
    (value >>> 16) & 0xff,
    (value >>> 8) & 0xff,
    value & 0xff,
  );
}

function concat(parts: Uint8Array[]): Uint8Array {
  const result = new Uint8Array(parts.reduce((length, part) => length + part.length, 0));
  let offset = 0;
  for (const part of parts) {
    result.set(part, offset);
    offset += part.length;
  }
  return result;
}

function chunk(type: string, data: Uint8Array): Uint8Array {
  const typeAndData = concat([new TextEncoder().encode(type), data]);
  return concat([toBytes(data.length), typeAndData, toBytes(crc32(typeAndData))]);
}

/** zlib-wrapped DEFLATE, as PNG requires. CompressionStream is available in Workers and Node. */
async function deflate(data: Uint8Array): Promise<Uint8Array> {
  const stream = new Blob([data]).stream().pipeThrough(new CompressionStream('deflate'));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

/**
 * Encodes the code as a 1-bit grayscale PNG (black and white, no palette, no dependencies).
 * Each module becomes a `scale` x `scale` block, with the quiet zone drawn in white.
 */
export async function renderQrPng(matrix: QrMatrix, options: QrPngOptions): Promise<Uint8Array> {
  const { totalModules, quietZoneModules } = layoutFor(matrix, options.quietZoneModules);
  const { scale } = options;
  const width = totalModules * scale;
  const rowBytes = Math.ceil(width / 8);
  const stride = 1 + rowBytes; // each scanline starts with a filter-type byte (0 = none)
  const raw = new Uint8Array(totalModules * scale * stride);

  for (let moduleRow = 0; moduleRow < totalModules; moduleRow += 1) {
    // One scanline, all white (bit 1), then clear the bits of every dark pixel.
    const scanline = new Uint8Array(stride).fill(0xff);
    scanline[0] = 0;
    const row = matrix[moduleRow - quietZoneModules];
    row?.forEach((isDark, moduleColumn) => {
      if (!isDark) return;
      const firstPixel = (moduleColumn + quietZoneModules) * scale;
      for (let pixel = firstPixel; pixel < firstPixel + scale; pixel += 1) {
        const index = 1 + (pixel >> 3);
        scanline[index] = (scanline[index] ?? 0xff) & ~(0x80 >> (pixel & 7));
      }
    });
    for (let repeat = 0; repeat < scale; repeat += 1) {
      raw.set(scanline, (moduleRow * scale + repeat) * stride);
    }
  }

  const header = concat([
    toBytes(width),
    toBytes(width),
    Uint8Array.of(BIT_DEPTH_1, COLOR_TYPE_GRAYSCALE, 0, 0, 0),
  ]);
  return concat([
    PNG_SIGNATURE,
    chunk('IHDR', header),
    chunk('IDAT', await deflate(raw)),
    chunk('IEND', new Uint8Array()),
  ]);
}
