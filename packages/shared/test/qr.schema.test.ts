import { describe, expect, it } from 'vitest';
import { buildQrPath, qrQuerySchema } from '../src/schemas/qr.schema';

describe('qrQuerySchema', () => {
  it('defaults to a 512px SVG that is displayed, not downloaded', () => {
    expect(qrQuerySchema.parse({})).toEqual({ format: 'svg', size: 512, download: false });
  });

  it('accepts the supported options from a query string', () => {
    expect(qrQuerySchema.parse({ format: 'png', size: '256', download: '1' })).toEqual({
      format: 'png',
      size: 256,
      download: true,
    });
    expect(qrQuerySchema.parse({ download: 'false' }).download).toBe(false);
  });

  it.each([
    { format: 'gif' },
    { format: 'SVG' },
    { size: '127' },
    { size: '1025' },
    { size: 'big' },
    { size: '256.5' },
    { download: 'yes' },
  ])('rejects %j', (query) => {
    expect(qrQuerySchema.safeParse(query).success).toBe(false);
  });
});

describe('buildQrPath', () => {
  const id = '5f1c2b9e-6a4d-4c58-9a3e-0d7f6a1b2c3d';

  it('builds a bare path with no options', () => {
    expect(buildQrPath(id)).toBe(`/api/v1/urls/${id}/qr`);
  });

  it('adds only the options that were given', () => {
    expect(buildQrPath(id, { format: 'png', size: 300, download: true })).toBe(
      `/api/v1/urls/${id}/qr?format=png&size=300&download=1`,
    );
    expect(buildQrPath(id, { download: false })).toBe(`/api/v1/urls/${id}/qr`);
  });

  it('produces query strings its own schema accepts', () => {
    const query = Object.fromEntries(
      new URLSearchParams(buildQrPath(id, { format: 'png', size: 640 }).split('?')[1]),
    );

    expect(qrQuerySchema.parse(query)).toMatchObject({ format: 'png', size: 640 });
  });
});
