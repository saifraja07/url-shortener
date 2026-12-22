import { layoutFor, type QrMatrix } from './qr-matrix';

export interface QrSvgOptions {
  /** Rendered width and height in pixels. The drawing itself scales (it is vector). */
  size: number;
  quietZoneModules: number;
}

/**
 * Renders the code as a self-contained SVG: a white background and ONE path made of horizontal
 * runs of dark modules. It is built purely from the boolean matrix, so no user-controlled text
 * is ever placed in the markup, and it contains no scripts, links or external references.
 */
export function renderQrSvg(matrix: QrMatrix, options: QrSvgOptions): string {
  const { totalModules, quietZoneModules } = layoutFor(matrix, options.quietZoneModules);

  let path = '';
  matrix.forEach((row, y) => {
    let x = 0;
    while (x < row.length) {
      if (!row[x]) {
        x += 1;
        continue;
      }
      const start = x;
      while (x < row.length && row[x]) x += 1;
      const run = x - start;
      path += `M${String(start + quietZoneModules)} ${String(y + quietZoneModules)}h${String(run)}v1h-${String(run)}z`;
    }
  });

  const total = String(totalModules);
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${total} ${total}" ` +
    `width="${String(options.size)}" height="${String(options.size)}" shape-rendering="crispEdges">` +
    `<rect width="${total}" height="${total}" fill="#fff"/>` +
    `<path d="${path}" fill="#000"/></svg>`
  );
}
