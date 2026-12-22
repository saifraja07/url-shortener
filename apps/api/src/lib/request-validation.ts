import type { Context } from 'hono';
import type { z } from 'zod';
import { ERROR_CODES } from '@url-shortener/shared';
import { AppError } from './app-error';

function parseWithSchema<Schema extends z.ZodType>(
  schema: Schema,
  input: unknown,
): z.output<Schema> {
  const result = schema.safeParse(input);
  if (result.success) return result.data;

  throw new AppError(
    ERROR_CODES.VALIDATION_FAILED,
    'Request validation failed.',
    400,
    result.error.issues.map((issue) => ({ path: issue.path.join('.'), message: issue.message })),
  );
}

export async function parseJsonBody<Schema extends z.ZodType>(
  c: Context,
  schema: Schema,
): Promise<z.output<Schema>> {
  const body: unknown = await c.req.json().catch(() => undefined);
  return parseWithSchema(schema, body);
}

export function parseQuery<Schema extends z.ZodType>(c: Context, schema: Schema): z.output<Schema> {
  return parseWithSchema(schema, c.req.query());
}
