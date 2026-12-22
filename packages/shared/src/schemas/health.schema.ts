import { z } from 'zod';

export const healthStatusSchema = z.enum(['ok', 'degraded']);

export const healthResponseSchema = z.object({
  data: z.object({
    status: healthStatusSchema,
    timestamp: z.string(),
  }),
});

export const readinessResponseSchema = z.object({
  data: z.object({
    status: healthStatusSchema,
    timestamp: z.string(),
    checks: z.object({
      database: healthStatusSchema,
    }),
  }),
});

export type HealthResponse = z.infer<typeof healthResponseSchema>;
export type ReadinessResponse = z.infer<typeof readinessResponseSchema>;
