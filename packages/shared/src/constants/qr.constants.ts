export const QR_FORMATS = ['svg', 'png'] as const;
export type QrFormat = (typeof QR_FORMATS)[number];

export const DEFAULT_QR_FORMAT: QrFormat = 'svg';
export const QR_MIN_SIZE = 128;
export const QR_MAX_SIZE = 1024;
export const DEFAULT_QR_SIZE = 512;

/** The blank border around a code, in modules. 4 is the minimum the QR specification requires. */
export const QR_QUIET_ZONE_MODULES = 4;
