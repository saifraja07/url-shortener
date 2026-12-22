import { encode } from 'uqr';

/** Rows of modules; true = dark. Does not include the quiet zone. */
export type QrMatrix = readonly (readonly boolean[])[];

/**
 * Error correction level M (about 15% of the code can be damaged or covered) is the usual
 * trade-off for URLs: much denser codes at Q or H are harder to scan from a screen or a small print.
 */
export function encodeQrMatrix(text: string): QrMatrix {
  return encode(text, { ecc: 'M', border: 0 }).data;
}

export interface QrLayout {
  /** Modules per side including the quiet zone. */
  totalModules: number;
  quietZoneModules: number;
}

export function layoutFor(matrix: QrMatrix, quietZoneModules: number): QrLayout {
  return { totalModules: matrix.length + 2 * quietZoneModules, quietZoneModules };
}

/**
 * Whole pixels per module for a target size: the nearest whole number, so the image is as close
 * to the request as integer scaling allows (within half a module either way). Integer scaling
 * keeps module edges crisp, which matters for scanners. Never less than 1 pixel per module.
 */
export function pixelsPerModule(totalModules: number, targetSize: number): number {
  return Math.max(1, Math.round(targetSize / totalModules));
}
