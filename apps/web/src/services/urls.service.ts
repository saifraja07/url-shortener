import {
  ERROR_CODES,
  createUrlResponseSchema,
  listUrlsResponseSchema,
  urlAnalyticsResponseSchema,
  urlResponseSchema,
  urlSummaryResponseSchema,
  type CreateUrlInput,
  type ListUrlsResponse,
  type SortOrder,
  type UpdateUrlInput,
  type UrlSortField,
  type UrlStatus,
} from '@url-shortener/shared';
import { z } from 'zod';
import { ApiRequestError, apiRequest } from './api-client';

export function createShortUrl(input: CreateUrlInput) {
  return apiRequest({
    method: 'POST',
    path: '/urls',
    schema: createUrlResponseSchema,
    body: input,
  });
}

export interface UrlsQuery {
  page?: number;
  pageSize?: number;
  q?: string;
  status?: UrlStatus;
  sortBy?: UrlSortField;
  sortOrder?: SortOrder;
}

function toSearchParams(query: UrlsQuery): string {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(query)) {
    if (value !== undefined && value !== '') params.set(key, String(value));
  }
  return params.toString();
}

/**
 * Lists the caller's links (a signed-in user's, or the current guest's). A visitor with no
 * session simply has no links yet, which is not an error.
 */
export async function fetchUrls(query: UrlsQuery = {}): Promise<ListUrlsResponse> {
  const queryString = toSearchParams(query);
  try {
    return await apiRequest({
      method: 'GET',
      path: queryString === '' ? '/urls' : `/urls?${queryString}`,
      schema: listUrlsResponseSchema,
    });
  } catch (error) {
    if (error instanceof ApiRequestError && error.code === ERROR_CODES.GUEST_SESSION_REQUIRED) {
      const page = query.page ?? 1;
      const pageSize = query.pageSize ?? 20;
      return { data: [], pagination: { page, pageSize, totalItems: 0, totalPages: 0 } };
    }
    throw error;
  }
}

export async function fetchUrlSummary() {
  const response = await apiRequest({
    method: 'GET',
    path: '/urls/summary',
    schema: urlSummaryResponseSchema,
  });
  return response.data;
}

export function updateUrl(id: string, input: UpdateUrlInput) {
  return apiRequest({
    method: 'PATCH',
    path: `/urls/${id}`,
    schema: urlResponseSchema,
    body: input,
  });
}

export async function deleteUrl(id: string): Promise<void> {
  // The API answers 204 No Content, which the client reads as a null body.
  await apiRequest({ method: 'DELETE', path: `/urls/${id}`, schema: z.null() });
}

export async function fetchUrl(id: string) {
  const response = await apiRequest({
    method: 'GET',
    path: `/urls/${id}`,
    schema: urlResponseSchema,
  });
  return response.data;
}

export async function fetchUrlAnalytics(id: string, days: number) {
  const response = await apiRequest({
    method: 'GET',
    path: `/urls/${id}/analytics?days=${String(days)}`,
    schema: urlAnalyticsResponseSchema,
  });
  return response.data;
}
