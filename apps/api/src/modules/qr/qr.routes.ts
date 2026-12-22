import { Hono } from 'hono';
import type { AppEnv } from '../../app-env';
import { getQrCode } from './qr.controller';

export const qrRoutes = new Hono<AppEnv>().get('/', getQrCode);
