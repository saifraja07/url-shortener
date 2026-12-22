import { z } from 'zod';

export const guestSessionResponseSchema = z.object({
  data: z.object({ expiresAt: z.string() }),
});

export type GuestSessionResponse = z.infer<typeof guestSessionResponseSchema>;
