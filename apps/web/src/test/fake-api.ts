import type { AuthUser, SessionResource, UrlAnalytics, UrlResource } from '@url-shortener/shared';
import { errorResponse, jsonResponse, stubFetch, type StubbedRequest } from './fetch-stub';
import { sampleAnalytics } from './sample-data';

type RouteHandler = (request: StubbedRequest) => Response | Promise<Response>;
type RouteTable = Record<string, RouteHandler>;

export interface FakeApiState {
  user: AuthUser | null;
  links: UrlResource[];
  sessions: SessionResource[];
  /** Returned by the analytics endpoint; defaults to sample data shaped to the requested range. */
  analytics: UrlAnalytics | null;
}

export function sampleUser(overrides: Partial<AuthUser> = {}): AuthUser {
  return {
    id: '0f6c1d2e-8a3b-4c5d-9e7f-1a2b3c4d5e6f',
    email: 'ada@example.com',
    displayName: 'Ada',
    createdAt: '2026-12-01T10:00:00.000Z',
    ...overrides,
  };
}

const UUID_SEGMENT = /\/(urls|sessions)\/[0-9a-f-]{36}(\/analytics)?$/;

function statusOf(link: Pick<UrlResource, 'isActive' | 'expiresAt'>): UrlResource['status'] {
  if (!link.isActive) return 'disabled';
  if (link.expiresAt !== null && new Date(link.expiresAt).getTime() <= Date.now()) return 'expired';
  return 'active';
}

function listResponse(state: FakeApiState, request: StubbedRequest): Response {
  const params = new URL(request.url, 'http://localhost').searchParams;
  const search = params.get('q')?.toLowerCase();
  const status = params.get('status');
  const sortBy = params.get('sortBy') === 'originalUrl' ? 'originalUrl' : 'createdAt';
  const direction = params.get('sortOrder') === 'asc' ? 1 : -1;
  const page = Number(params.get('page') ?? 1);
  const pageSize = Number(params.get('pageSize') ?? 20);

  const matching = state.links
    .filter((link) => status === null || link.status === status)
    .filter(
      (link) =>
        search === undefined ||
        link.originalUrl.toLowerCase().includes(search) ||
        link.shortCode.toLowerCase().includes(search),
    )
    .sort((left, right) => direction * left[sortBy].localeCompare(right[sortBy]));

  return jsonResponse({
    data: matching.slice((page - 1) * pageSize, page * pageSize),
    pagination: {
      page,
      pageSize,
      totalItems: matching.length,
      totalPages: Math.ceil(matching.length / pageSize),
    },
  });
}

/**
 * A small in-memory stand-in for the API. Routes are keyed "METHOD /api/v1/path" (an id segment
 * is written ":id"); tests override only the endpoints they care about and may mutate `state`
 * to simulate server-side changes.
 */
export function createFakeApi(
  initial: Partial<FakeApiState> = {},
  routes: RouteTable | ((state: FakeApiState) => RouteTable) = {},
) {
  const state: FakeApiState = { user: null, links: [], sessions: [], analytics: null, ...initial };
  const overrides = typeof routes === 'function' ? routes(state) : routes;

  const defaults: RouteTable = {
    'GET /api/v1/auth/me': () =>
      state.user
        ? jsonResponse({ data: { user: state.user } })
        : errorResponse(401, 'UNAUTHENTICATED', 'You need to sign in.'),
    'GET /api/v1/urls': (request) =>
      state.user || state.links.length > 0
        ? listResponse(state, request)
        : errorResponse(401, 'GUEST_SESSION_REQUIRED', 'A valid guest session is required.'),
    'GET /api/v1/urls/summary': () =>
      jsonResponse({
        data: {
          totalLinks: state.links.length,
          totalClicks: state.links.reduce((sum, link) => sum + link.clickCount, 0),
          activeLinks: state.links.filter((link) => link.status === 'active').length,
          disabledLinks: state.links.filter((link) => link.status === 'disabled').length,
          expiredLinks: state.links.filter((link) => link.status === 'expired').length,
        },
      }),
    'GET /api/v1/urls/:id': (request) => {
      const id = request.url.split('/').pop();
      const link = state.links.find((candidate) => candidate.id === id);
      return link
        ? jsonResponse({ data: link })
        : errorResponse(404, 'URL_NOT_FOUND', 'This link does not exist.');
    },
    'GET /api/v1/urls/:id/analytics': (request) => {
      const days = Number(new URL(request.url, 'http://localhost').searchParams.get('days') ?? 30);
      return jsonResponse({ data: state.analytics ?? sampleAnalytics(days) });
    },
    'PATCH /api/v1/urls/:id': (request) => {
      const id = request.url.split('/').pop();
      const link = state.links.find((candidate) => candidate.id === id);
      if (!link) return errorResponse(404, 'URL_NOT_FOUND', 'This link does not exist.');
      Object.assign(link, request.body);
      link.status = statusOf(link);
      return jsonResponse({ data: link });
    },
    'DELETE /api/v1/urls/:id': (request) => {
      const id = request.url.split('/').pop();
      state.links = state.links.filter((candidate) => candidate.id !== id);
      return new Response(null, { status: 204 });
    },
    'GET /api/v1/auth/sessions': () => jsonResponse({ data: state.sessions }),
    'DELETE /api/v1/auth/sessions/:id': (request) => {
      const id = request.url.split('/').pop();
      const revoked = state.sessions.find((session) => session.id === id);
      state.sessions = state.sessions.filter((session) => session.id !== id);
      if (revoked?.isCurrent) state.user = null;
      return new Response(null, { status: 204 });
    },
    'DELETE /api/v1/auth/sessions': () => {
      state.sessions = state.sessions.filter((session) => session.isCurrent);
      return new Response(null, { status: 204 });
    },
    'PATCH /api/v1/users/me': (request) => {
      const body = (request.body ?? {}) as { displayName?: string | null; email?: string };
      if (!state.user) return errorResponse(401, 'UNAUTHENTICATED', 'You need to sign in.');
      state.user = {
        ...state.user,
        ...(body.displayName !== undefined && { displayName: body.displayName }),
        ...(body.email !== undefined && { email: body.email }),
      };
      return jsonResponse({ data: { user: state.user } });
    },
    'POST /api/v1/users/me/password': () => new Response(null, { status: 204 }),
    'DELETE /api/v1/users/me': () => {
      state.user = null;
      state.links = [];
      return new Response(null, { status: 204 });
    },
    'POST /api/v1/auth/logout': () => {
      state.user = null;
      return new Response(null, { status: 204 });
    },
  };

  const handler: RouteHandler = (request) => {
    const { pathname } = new URL(request.url, 'http://localhost');
    const key = `${request.method} ${pathname.replace(UUID_SEGMENT, (_match, resource: string, analytics: string | undefined) => `/${resource}/:id${analytics ?? ''}`)}`;
    const route = overrides[key] ?? defaults[key];
    return route
      ? route(request)
      : errorResponse(404, 'NOT_FOUND', `No fake route for ${request.method} ${pathname}`);
  };

  return { state, ...stubFetch(handler) };
}
