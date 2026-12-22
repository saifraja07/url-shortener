import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { HomePage } from './home-page';
import { errorResponse, jsonResponse, stubFetch, type StubbedRequest } from '../test/fetch-stub';
import { listBody, sampleUrl } from '../test/sample-data';

afterEach(() => {
  vi.unstubAllGlobals();
});

function renderHomePage() {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter>
        <HomePage />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

const SIGNED_OUT = () => errorResponse(401, 'UNAUTHENTICATED', 'You need to sign in.');

/** Like stubFetch, but answers the header's /auth/me lookup as a signed-out visitor. */
function stubApi(handler: Parameters<typeof stubFetch>[0]) {
  return stubFetch((request) =>
    request.url.endsWith('/auth/me') ? SIGNED_OUT() : handler(request),
  );
}

const NO_SESSION = () =>
  errorResponse(401, 'GUEST_SESSION_REQUIRED', 'A valid guest session is required.');

function isCreate(request: StubbedRequest) {
  return request.method === 'POST';
}

async function submitUrl(user: ReturnType<typeof userEvent.setup>, value: string) {
  await user.type(screen.getByLabelText('Long URL to shorten'), value);
  await user.click(screen.getByRole('button', { name: 'Shorten' }));
}

describe('HomePage: recent links', () => {
  it('shows a loading state, then the empty state for a first-time visitor', async () => {
    stubApi(NO_SESSION);
    renderHomePage();

    expect(screen.getByText('Loading your links…')).toBeInTheDocument();
    expect(await screen.findByText('Links you create will show up here.')).toBeInTheDocument();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('lists existing guest links', async () => {
    stubApi(() => jsonResponse(listBody([sampleUrl()])));
    renderHomePage();

    const section = screen.getByRole('region', { name: 'Recent links' });
    const link = await within(section).findByRole('link', { name: 'https://sho.rt/abc1234' });
    expect(link).toHaveAttribute('rel', 'noopener noreferrer');
    expect(link).toHaveAttribute('target', '_blank');
  });

  it('offers a retry when loading fails', async () => {
    const user = userEvent.setup();
    let shouldFail = true;
    stubApi(() =>
      shouldFail
        ? errorResponse(500, 'INTERNAL_ERROR', 'Something went wrong.')
        : jsonResponse(listBody([sampleUrl()])),
    );
    renderHomePage();

    expect(await screen.findByText(/couldn.t load your links/i)).toBeInTheDocument();
    shouldFail = false;
    await user.click(screen.getByRole('button', { name: 'Try again' }));

    expect(await screen.findByText('https://sho.rt/abc1234')).toBeInTheDocument();
  });
});

describe('HomePage: shortening', () => {
  it('rejects an unsafe URL in the browser without calling the API', async () => {
    const user = userEvent.setup();
    const { requests } = stubApi(NO_SESSION);
    renderHomePage();

    await submitUrl(user, 'javascript:alert(1)');

    expect(await screen.findByRole('alert')).toHaveTextContent(/valid http/i);
    expect(screen.getByLabelText('Long URL to shorten')).toHaveAttribute('aria-invalid', 'true');
    expect(requests.some(isCreate)).toBe(false);
  });

  it('shows an error for empty input and clears it when typing', async () => {
    const user = userEvent.setup();
    stubApi(NO_SESSION);
    renderHomePage();

    await user.click(screen.getByRole('button', { name: 'Shorten' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Enter a URL');

    await user.type(screen.getByLabelText('Long URL to shorten'), 'a');
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('adds https:// to a bare domain, shows the result, and refreshes recent links', async () => {
    const user = userEvent.setup();
    let created = false;
    const { requests } = stubApi((request) => {
      if (isCreate(request)) {
        created = true;
        return jsonResponse({ data: sampleUrl({ originalUrl: 'https://example.com/page' }) }, 201);
      }
      return created ? jsonResponse(listBody([sampleUrl()])) : NO_SESSION();
    });
    renderHomePage();

    await submitUrl(user, 'example.com/page');

    const result = await screen.findByRole('region', { name: 'Your short link is ready' });
    expect(
      within(result).getByRole('link', { name: 'https://sho.rt/abc1234' }),
    ).toBeInTheDocument();
    expect(requests.find(isCreate)?.body).toEqual({ originalUrl: 'https://example.com/page' });
    expect(screen.getByLabelText('Long URL to shorten')).toHaveValue('');

    const recent = await screen.findByRole('region', { name: 'Recent links' });
    expect(await within(recent).findByText('https://sho.rt/abc1234')).toBeInTheDocument();
  });

  it('does not wipe what the user typed while the request was in flight', async () => {
    const user = userEvent.setup();
    let release: (response: Response) => void = () => undefined;
    stubApi((request) =>
      isCreate(request)
        ? new Promise<Response>((resolve) => {
            release = resolve;
          })
        : NO_SESSION(),
    );
    renderHomePage();
    await submitUrl(user, 'https://example.com/first');

    const input = screen.getByLabelText('Long URL to shorten');
    await user.clear(input);
    await user.type(input, 'https://example.com/second');
    release(jsonResponse({ data: sampleUrl() }, 201));

    expect(
      await screen.findByRole('region', { name: 'Your short link is ready' }),
    ).toBeInTheDocument();
    expect(input).toHaveValue('https://example.com/second');
  });

  it('disables the button while a request is in flight', async () => {
    const user = userEvent.setup();
    stubApi((request) =>
      isCreate(request) ? new Promise<Response>(() => undefined) : NO_SESSION(),
    );
    renderHomePage();

    await submitUrl(user, 'https://example.com');

    expect(await screen.findByRole('button', { name: 'Shortening…' })).toBeDisabled();
  });

  it.each([
    [
      'a rate limit',
      () => errorResponse(429, 'RATE_LIMITED', 'Too many requests.'),
      /going a bit fast/i,
    ],
    [
      'a server validation error',
      () =>
        errorResponse(400, 'VALIDATION_FAILED', 'Request validation failed.', [
          { path: 'originalUrl', message: 'Links to this service cannot be shortened' },
        ]),
      /cannot be shortened/i,
    ],
    [
      'an unexpected failure',
      () => errorResponse(500, 'INTERNAL_ERROR', 'x'),
      /something went wrong/i,
    ],
  ])('explains %s in plain language', async (_label, failure, expected) => {
    const user = userEvent.setup();
    stubApi((request) => (isCreate(request) ? failure() : NO_SESSION()));
    renderHomePage();

    await submitUrl(user, 'https://example.com');

    expect(await screen.findByRole('alert')).toHaveTextContent(expected);
  });

  it('explains a network failure', async () => {
    const user = userEvent.setup();
    vi.stubGlobal('fetch', (_input: RequestInfo | URL, init?: RequestInit) =>
      init?.method === 'POST'
        ? Promise.reject(new TypeError('offline'))
        : Promise.resolve(NO_SESSION()),
    );
    renderHomePage();

    await submitUrl(user, 'https://example.com');

    expect(await screen.findByRole('alert')).toHaveTextContent(/can.t reach the server/i);
  });
});

describe('HomePage: copying', () => {
  it('copies a recent link and confirms it', async () => {
    const user = userEvent.setup();
    stubApi(() => jsonResponse(listBody([sampleUrl()])));
    renderHomePage();

    await user.click(await screen.findByRole('button', { name: 'Copy link abc1234' }));

    expect(await navigator.clipboard.readText()).toBe('https://sho.rt/abc1234');
    expect(screen.getByRole('button', { name: 'Copied link abc1234' })).toBeInTheDocument();
  });

  it('reports when copying is not possible', async () => {
    const user = userEvent.setup();
    stubApi(() => jsonResponse(listBody([sampleUrl()])));
    renderHomePage();
    vi.spyOn(navigator.clipboard, 'writeText').mockRejectedValue(new Error('denied'));

    await user.click(await screen.findByRole('button', { name: 'Copy link abc1234' }));

    expect(
      await screen.findByRole('button', { name: 'Copy failed link abc1234' }),
    ).toBeInTheDocument();
  });
});
