import { GUEST_SESSION_TTL_DAYS } from '@url-shortener/shared';

const MILLISECONDS_PER_DAY = 24 * 60 * 60 * 1000;

export const GUEST_SESSION_TTL_MS = GUEST_SESSION_TTL_DAYS * MILLISECONDS_PER_DAY;
export const GUEST_SESSION_COOKIE_NAME = 'guest_session';
