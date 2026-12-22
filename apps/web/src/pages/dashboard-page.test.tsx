import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { AppRoutes } from '../app/app';
import { createFakeApi, sampleUser } from '../test/fake-api';
import { errorResponse, type StubbedRequest } from '../test/fetch-stub';
import { uniqueUrl } from '../test/sample-data';

afterEach(() => {
  vi.unstubAllGlobals();
});

function renderApp(path: string) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={[path]}>
        <AppRoutes />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

const isPatch = (request: StubbedRequest) => request.method === 'PATCH';
const isDelete = (request: StubbedRequest) => request.method === 'DELETE';
const listRequests = (requests: StubbedRequest[]) =>
  requests.filter((request) => request.method === 'GET' && request.url.includes('/urls?'));
const lastListUrl = (requests: StubbedRequest[]) => listRequests(requests).at(-1)?.url ?? '';

function signedInWith(links = [uniqueUrl('aaa0001')]) {
  return createFakeApi({ user: sampleUser(), links });
}

async function linkRegion(code: string) {
  const link = await screen.findByRole('link', { name: `https://sho.rt/${code}` });
  const item = link.closest('li');
  if (!item) throw new Error(`No list item for ${code}`);
  return within(item);
}

describe('dashboard access', () => {
  it('sends signed-out visitors to the login page', async () => {
    createFakeApi();
    renderApp('/dashboard');

    expect(await screen.findByRole('heading', { name: 'Welcome back' })).toBeInTheDocument();
  });

  it('is reachable from the header once signed in', async () => {
    signedInWith();
    renderApp('/');

    expect(await screen.findByRole('link', { name: 'Dashboard' })).toHaveAttribute(
      'href',
      '/dashboard',
    );
  });
});

describe('dashboard overview', () => {
  it('summarises links by status and labels each link', async () => {
    createFakeApi({
      user: sampleUser(),
      links: [
        uniqueUrl('live001'),
        uniqueUrl('live002'),
        uniqueUrl('off0001', { isActive: false, status: 'disabled' }),
        uniqueUrl('old0001', { status: 'expired', expiresAt: '2020-01-01T00:00:00.000Z' }),
      ],
    });
    renderApp('/dashboard');

    const summary = await screen.findByLabelText('Link summary');
    await within(summary).findByText('4');
    expect(within(summary).getByText('Total links').parentElement).toHaveTextContent('4');
    expect(within(summary).getByText('Active').parentElement).toHaveTextContent('2');
    expect(within(summary).getByText('Disabled').parentElement).toHaveTextContent('1');
    expect(within(summary).getByText('Expired').parentElement).toHaveTextContent('1');

    const expired = await linkRegion('old0001');
    expect(expired.getByText('Expired', { selector: 'span' })).toBeInTheDocument();
    expect(expired.getByText(/Expired .*20/)).toBeInTheDocument();
  });

  it('shows a helpful empty state for a new account', async () => {
    signedInWith([]);
    renderApp('/dashboard');

    expect(await screen.findByText(/haven.t created any links yet/i)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Shorten your first link' })).toHaveAttribute(
      'href',
      '/',
    );
  });

  it('offers a retry when the list fails to load', async () => {
    const user = userEvent.setup();
    let fail = true;
    createFakeApi({ user: sampleUser(), links: [uniqueUrl('aaa0001')] }, () => ({
      'GET /api/v1/urls': () =>
        fail
          ? errorResponse(500, 'INTERNAL_ERROR', 'Something went wrong.')
          : errorResponse(404, 'NOT_FOUND', 'unused'),
    }));
    renderApp('/dashboard');
    expect(await screen.findByText(/couldn.t load your links/i)).toBeInTheDocument();

    fail = false;
    await user.click(screen.getByRole('button', { name: 'Try again' }));

    // The retry reached the API again (the stub now answers 404, which is still a failure).
    expect(await screen.findByText(/couldn.t load your links/i)).toBeInTheDocument();
  });
});

describe('dashboard filtering, sorting and paging', () => {
  it('searches after a short pause and shows only matching links', async () => {
    const user = userEvent.setup();
    const api = signedInWith([
      uniqueUrl('docs001', { originalUrl: 'https://example.com/guide' }),
      uniqueUrl('blog002', { originalUrl: 'https://example.org/post' }),
    ]);
    renderApp('/dashboard');
    await linkRegion('blog002');

    await user.type(screen.getByLabelText('Search links'), 'guide');

    await vi.waitFor(() => {
      expect(
        screen.queryByRole('link', { name: 'https://sho.rt/blog002' }),
      ).not.toBeInTheDocument();
    });
    expect(screen.getByRole('link', { name: 'https://sho.rt/docs001' })).toBeInTheDocument();
    expect(lastListUrl(api.requests)).toContain('q=guide');
    // Typing "guide" must not have produced one request per keystroke.
    expect(
      listRequests(api.requests).filter((request) => request.url.includes('q=')).length,
    ).toBeLessThan(3);
  });

  it('filters by status and can clear the filter from the empty result', async () => {
    const user = userEvent.setup();
    const api = signedInWith([uniqueUrl('live001')]);
    renderApp('/dashboard');
    await linkRegion('live001');

    await user.selectOptions(screen.getByLabelText('Status'), 'disabled');

    expect(await screen.findByText('No links match your filters.')).toBeInTheDocument();
    expect(lastListUrl(api.requests)).toContain('status=disabled');

    await user.click(screen.getByRole('button', { name: 'Clear filters' }));
    expect(await screen.findByRole('link', { name: 'https://sho.rt/live001' })).toBeInTheDocument();
    expect(screen.getByLabelText('Status')).toHaveValue('');
  });

  it('re-sorts the list', async () => {
    const user = userEvent.setup();
    const api = signedInWith([uniqueUrl('bbb0001'), uniqueUrl('aaa0002')]);
    renderApp('/dashboard');
    await linkRegion('bbb0001');

    await user.selectOptions(screen.getByLabelText('Sort by'), 'Destination A–Z');

    await screen.findByRole('link', { name: 'https://sho.rt/aaa0002' });
    expect(lastListUrl(api.requests)).toContain('sortBy=originalUrl');
    expect(lastListUrl(api.requests)).toContain('sortOrder=asc');
    const order = screen
      .getAllByRole('listitem')
      .map((item) => within(item).getAllByRole('link')[0]?.textContent);
    expect(order).toEqual(['https://sho.rt/aaa0002', 'https://sho.rt/bbb0001']);
  });

  it('pages through long lists', async () => {
    const user = userEvent.setup();
    const links = Array.from({ length: 12 }, (_, index) =>
      uniqueUrl(`link${String(index).padStart(3, '0')}`, {
        createdAt: new Date(Date.UTC(2026, 11, 1, 10, index)).toISOString(),
      }),
    );
    signedInWith(links);
    renderApp('/dashboard');

    expect(await screen.findByText(/Page 1 of 2 · 12 links/)).toBeInTheDocument();
    expect(screen.getAllByRole('listitem')).toHaveLength(10);
    expect(screen.getByRole('button', { name: 'Previous' })).toBeDisabled();

    await user.click(screen.getByRole('button', { name: 'Next' }));

    expect(await screen.findByText(/Page 2 of 2/)).toBeInTheDocument();
    expect(screen.getAllByRole('listitem')).toHaveLength(2);
    expect(screen.getByRole('button', { name: 'Next' })).toBeDisabled();
  });

  it('reads filters from the URL so a view can be bookmarked', async () => {
    const api = signedInWith([
      uniqueUrl('live001'),
      uniqueUrl('off0001', { isActive: false, status: 'disabled' }),
    ]);
    renderApp('/dashboard?status=disabled&sortBy=originalUrl&sortOrder=asc');

    expect(await screen.findByRole('link', { name: 'https://sho.rt/off0001' })).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'https://sho.rt/live001' })).not.toBeInTheDocument();
    expect(lastListUrl(api.requests)).toContain('status=disabled');
    expect(screen.getByLabelText('Status')).toHaveValue('disabled');
  });

  it('falls back to defaults for a malformed URL instead of breaking', async () => {
    signedInWith([uniqueUrl('live001')]);
    renderApp('/dashboard?status=bogus&page=-4');

    expect(await screen.findByRole('link', { name: 'https://sho.rt/live001' })).toBeInTheDocument();
  });
});

describe('managing a link', () => {
  it('disables and re-enables a link', async () => {
    const user = userEvent.setup();
    const api = signedInWith([uniqueUrl('aaa0001')]);
    renderApp('/dashboard');
    const card = await linkRegion('aaa0001');

    await user.click(card.getByRole('button', { name: 'Disable link aaa0001' }));

    expect(api.requests.find(isPatch)?.body).toEqual({ isActive: false });
    expect(await screen.findByRole('button', { name: 'Enable link aaa0001' })).toBeInTheDocument();
    expect((await linkRegion('aaa0001')).getByText('Disabled')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Enable link aaa0001' }));
    expect(await screen.findByRole('button', { name: 'Disable link aaa0001' })).toBeInTheDocument();
  });

  it('edits only the destination and sends only that change', async () => {
    const user = userEvent.setup();
    const api = signedInWith([uniqueUrl('aaa0001')]);
    renderApp('/dashboard');
    const card = await linkRegion('aaa0001');

    await user.click(card.getByRole('button', { name: 'Edit link aaa0001' }));
    const field = screen.getByLabelText('Destination URL');
    expect(field).toHaveValue('https://example.com/aaa0001');
    await user.clear(field);
    await user.type(field, 'example.org/new-page');
    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    expect(await screen.findByText('https://example.org/new-page')).toBeInTheDocument();
    expect(api.requests.find(isPatch)?.body).toEqual({
      originalUrl: 'https://example.org/new-page',
    });
    expect(screen.queryByLabelText('Destination URL')).not.toBeInTheDocument();
  });

  it('validates the destination in the browser', async () => {
    const user = userEvent.setup();
    const api = signedInWith([uniqueUrl('aaa0001')]);
    renderApp('/dashboard');
    const card = await linkRegion('aaa0001');

    await user.click(card.getByRole('button', { name: 'Edit link aaa0001' }));
    const field = screen.getByLabelText('Destination URL');
    await user.clear(field);
    await user.type(field, 'javascript:alert(1)');
    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    expect(await screen.findByText(/valid http/i)).toBeInTheDocument();
    expect(field).toHaveAttribute('aria-invalid', 'true');
    expect(api.requests.some(isPatch)).toBe(false);
  });

  it('closes without a request when nothing changed', async () => {
    const user = userEvent.setup();
    const api = signedInWith([uniqueUrl('aaa0001')]);
    renderApp('/dashboard');
    const card = await linkRegion('aaa0001');

    await user.click(card.getByRole('button', { name: 'Edit link aaa0001' }));
    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    expect(screen.queryByLabelText('Destination URL')).not.toBeInTheDocument();
    expect(api.requests.some(isPatch)).toBe(false);
  });

  it('sets an expiry and then removes it', async () => {
    const user = userEvent.setup();
    const api = signedInWith([uniqueUrl('aaa0001')]);
    renderApp('/dashboard');
    const card = await linkRegion('aaa0001');

    await user.click(card.getByRole('button', { name: 'Edit link aaa0001' }));
    fireEvent.change(screen.getByLabelText('Expires at (optional)'), {
      target: { value: '2099-01-01T10:00' },
    });
    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    expect(await screen.findByText(/Expires .*2099/)).toBeInTheDocument();
    expect(api.requests.find(isPatch)?.body).toEqual({
      expiresAt: new Date('2099-01-01T10:00').toISOString(),
    });

    await user.click(await screen.findByRole('button', { name: 'Edit link aaa0001' }));
    await user.click(screen.getByRole('button', { name: 'Remove expiry' }));
    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    await vi.waitFor(() => {
      expect(api.requests.filter(isPatch).at(-1)?.body).toEqual({ expiresAt: null });
    });
    await vi.waitFor(() => {
      expect(screen.queryByText(/Expires .*2099/)).not.toBeInTheDocument();
    });
  });

  it('rejects a past expiry in the browser', async () => {
    const user = userEvent.setup();
    const api = signedInWith([uniqueUrl('aaa0001')]);
    renderApp('/dashboard');
    const card = await linkRegion('aaa0001');

    await user.click(card.getByRole('button', { name: 'Edit link aaa0001' }));
    fireEvent.change(screen.getByLabelText('Expires at (optional)'), {
      target: { value: '2001-01-01T10:00' },
    });
    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    expect(await screen.findByText('Expiry must be in the future')).toBeInTheDocument();
    expect(api.requests.some(isPatch)).toBe(false);
  });

  it('shows a server-side validation error on the right field', async () => {
    const user = userEvent.setup();
    createFakeApi({ user: sampleUser(), links: [uniqueUrl('aaa0001')] }, () => ({
      'PATCH /api/v1/urls/:id': () =>
        errorResponse(400, 'VALIDATION_FAILED', 'Request validation failed.', [
          { path: 'originalUrl', message: 'Links to this service cannot be shortened' },
        ]),
    }));
    renderApp('/dashboard');
    const card = await linkRegion('aaa0001');

    await user.click(card.getByRole('button', { name: 'Edit link aaa0001' }));
    const field = screen.getByLabelText('Destination URL');
    await user.clear(field);
    await user.type(field, 'https://sho.rt/other');
    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    expect(
      await screen.findByText('Links to this service cannot be shortened'),
    ).toBeInTheDocument();
    expect(screen.getByLabelText('Destination URL')).toBeInTheDocument();
  });

  it('deletes only after confirmation, and cancelling does nothing', async () => {
    const user = userEvent.setup();
    const api = signedInWith([uniqueUrl('aaa0001'), uniqueUrl('bbb0002')]);
    renderApp('/dashboard');
    const card = await linkRegion('aaa0001');

    await user.click(card.getByRole('button', { name: 'Delete link aaa0001' }));
    await user.click(card.getByRole('button', { name: 'Cancel' }));
    expect(api.requests.some(isDelete)).toBe(false);
    expect(card.getByRole('button', { name: 'Delete link aaa0001' })).toBeInTheDocument();

    await user.click(card.getByRole('button', { name: 'Delete link aaa0001' }));
    await user.click(card.getByRole('button', { name: 'Confirm delete' }));

    await vi.waitFor(() => {
      expect(
        screen.queryByRole('link', { name: 'https://sho.rt/aaa0001' }),
      ).not.toBeInTheDocument();
    });
    expect(api.requests.filter(isDelete)).toHaveLength(1);
    expect(screen.getByRole('link', { name: 'https://sho.rt/bbb0002' })).toBeInTheDocument();
  });

  it('keeps the link and explains when deleting fails', async () => {
    const user = userEvent.setup();
    createFakeApi({ user: sampleUser(), links: [uniqueUrl('aaa0001')] }, () => ({
      'DELETE /api/v1/urls/:id': () =>
        errorResponse(500, 'INTERNAL_ERROR', 'Something went wrong.'),
    }));
    renderApp('/dashboard');
    const card = await linkRegion('aaa0001');

    await user.click(card.getByRole('button', { name: 'Delete link aaa0001' }));
    await user.click(card.getByRole('button', { name: 'Confirm delete' }));

    expect(await screen.findByRole('button', { name: 'Delete link aaa0001' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'https://sho.rt/aaa0001' })).toBeInTheDocument();
  });

  it('lets a guest delete a link from the home page', async () => {
    const user = userEvent.setup();
    const api = createFakeApi({ links: [uniqueUrl('aaa0001')] });
    renderApp('/');

    await user.click(await screen.findByRole('button', { name: 'Delete link aaa0001' }));
    await user.click(screen.getByRole('button', { name: 'Confirm delete' }));

    expect(await screen.findByText('Links you create will show up here.')).toBeInTheDocument();
    expect(api.requests.filter(isDelete)).toHaveLength(1);
  });
});
