import type { z } from 'zod';

export type FieldErrors = Partial<Record<string, string>>;

/** Keeps the first message per field, keyed by the top-level field name. */
export function fieldErrorsFromIssues(issues: z.core.$ZodIssue[]): FieldErrors {
  const errors: FieldErrors = {};
  for (const issue of issues) {
    const field = String(issue.path[0] ?? '');
    errors[field] ??= issue.message;
  }
  return errors;
}

export function fieldErrorsFromApiDetails(
  details: { path: string; message: string }[] | undefined,
): FieldErrors {
  const errors: FieldErrors = {};
  for (const detail of details ?? []) {
    errors[detail.path] ??= detail.message;
  }
  return errors;
}
