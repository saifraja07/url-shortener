import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { AppRoutes } from '../app/app';
import { createFakeApi, sampleUser } from '../test/fake-api';
import { errorResponse, type StubbedRequest } from '../test/fetch-stub';
import { sampleAnalytics, uniqueUrl } from '../test/sample-data';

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

const link = uniqueUrl('stat001', {
  clickCount: 12,
  originalUrl: 'https://example.com/landing-page',
});
const detailsPath = `/dashboard/links/${link.id}`;
const analyticsRequests = (requests: StubbedRequest[]) =>
  requests.filter((request) => request.url.includes('/analytics'));

function signedInApi(analytics = sampleAnalytics(30)) {
  return createFakeApi({ user: sampleUser(), links: [link], analytics });
}

describe('link details page', () => {
  it('sends signed-out visitors to the login page', async () => {
    createFakeApi({ links: [link] });
    renderApp(detailsPath);

    expect(await screen.findByRole('heading', { name: 'Welcome back' })).toBeInTheDocument();
  });

  it('shows the link, where it goes, and how to get back', async () => {
    signedInApi();
    renderApp(detailsPath);

    expect(
      await screen.findByRole('heading', { name: 'https://sho.rt/stat001' }),
    ).toBeInTheDocument();
    expect(screen.getByText('Active')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'https://example.com/landing-page' })).toHaveAttribute(
      'rel',
      'noopener noreferrer',
    );
    expect(screen.getByRole('button', { name: /copy short link/i })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /back to your links/i })).toHaveAttribute(
      'href',
      '/dashboard',
    );
  });

  it('shows all-time and in-range totals', async () => {
    signedInApi();
    renderApp(detailsPath);

    const total = (await screen.findByText('Total clicks')).parentElement;
    expect(total).toHaveTextContent('12');
    expect(screen.getByText('Last 30 days').parentElement).toHaveTextContent('4');
  });

  it('offers the daily clicks as an accessible table as well as a chart', async () => {
    signedInApi();
    renderApp(detailsPath);

    const figure = await screen.findByRole('figure', { name: 'Clicks per day' });
    const rows = within(figure).getAllByRole('row');
    expect(rows).toHaveLength(31); // header + 30 days
    expect(within(figure).getByText(/Busiest day: 3 clicks/)).toBeInTheDocument();
  });

  it('breaks clicks down with shares of the selected range', async () => {
    signedInApi();
    renderApp(detailsPath);

    const devices = await screen.findByRole('region', { name: 'Devices' });
    expect(within(devices).getByText('Desktop')).toBeInTheDocument();
    expect(devices).toHaveTextContent('3 (75%)');
    expect(devices).toHaveTextContent('1 (25%)');

    const referrers = screen.getByRole('region', { name: 'Referrers' });
    expect(within(referrers).getByText('twitter.com')).toBeInTheDocument();
    expect(within(referrers).getByText('Direct or unknown')).toBeInTheDocument();

    const countries = screen.getByRole('region', { name: 'Countries' });
    expect(within(countries).getByText('Germany')).toBeInTheDocument();
    expect(within(countries).getByText('Unknown')).toBeInTheDocument();
    expect(screen.getByRole('region', { name: 'Browsers' })).toHaveTextContent('Chrome');
    expect(screen.getByRole('region', { name: 'Operating systems' })).toHaveTextContent('macOS');
  });

  it('switches the time range and asks the API for it', async () => {
    const user = userEvent.setup();
    // No fixed analytics: the fake API shapes its answer to the range that was requested.
    const api = createFakeApi({ user: sampleUser(), links: [link] });
    renderApp(detailsPath);
    await screen.findByText('Last 30 days');
    expect(screen.getByRole('button', { name: '30 days' })).toHaveAttribute('aria-pressed', 'true');

    await user.click(screen.getByRole('button', { name: '7 days' }));

    expect(await screen.findByText('Last 7 days')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: '7 days' })).toHaveAttribute('aria-pressed', 'true');
    expect(analyticsRequests(api.requests).map((request) => request.url)).toEqual([
      `/api/v1/urls/${link.id}/analytics?days=30`,
      `/api/v1/urls/${link.id}/analytics?days=7`,
    ]);
    const figure = screen.getByRole('figure', { name: 'Clicks per day' });
    expect(within(figure).getAllByRole('row')).toHaveLength(8);
  });

  it('says so plainly when a link has never been clicked', async () => {
    signedInApi(
      sampleAnalytics(30, {
        totalClicks: 0,
        clicksInRange: 0,
        devices: [],
        browsers: [],
        operatingSystems: [],
        referrers: [],
        countries: [],
      }),
    );
    renderApp(detailsPath);

    expect(await screen.findByText(/no clicks yet/i)).toBeInTheDocument();
    expect(screen.queryByRole('figure')).not.toBeInTheDocument();
  });

  it('distinguishes "no clicks recently" from "never clicked"', async () => {
    signedInApi(
      sampleAnalytics(30, { totalClicks: 9, clicksInRange: 0, devices: [], referrers: [] }),
    );
    renderApp(detailsPath);

    expect(await screen.findByText('No clicks in the last 30 days.')).toBeInTheDocument();
    expect(screen.getByRole('figure', { name: 'Clicks per day' })).toBeInTheDocument();
  });

  it('is upfront that the numbers are approximate and no IPs are stored', async () => {
    signedInApi();
    renderApp(detailsPath);

    expect(await screen.findByText(/counts are approximate/i)).toBeInTheDocument();
    expect(screen.getByText(/don.t store ip addresses/i)).toBeInTheDocument();
  });

  it('shows a not-found page for a link that is not the user’s', async () => {
    createFakeApi({ user: sampleUser(), links: [] });
    renderApp(detailsPath);

    expect(await screen.findByRole('heading', { name: 'Link not found' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Back to your links' })).toHaveAttribute(
      'href',
      '/dashboard',
    );
  });

  it('offers a retry when the statistics fail to load', async () => {
    const user = userEvent.setup();
    let fail = true;
    createFakeApi({ user: sampleUser(), links: [link] }, () => ({
      'GET /api/v1/urls/:id/analytics': () =>
        fail
          ? errorResponse(500, 'INTERNAL_ERROR', 'Something went wrong.')
          : errorResponse(500, 'INTERNAL_ERROR', 'x'),
    }));
    renderApp(detailsPath);
    expect(await screen.findByText(/couldn.t load the statistics/i)).toBeInTheDocument();
    // The link itself still renders around the failed panel.
    expect(screen.getByRole('heading', { name: 'https://sho.rt/stat001' })).toBeInTheDocument();

    fail = false;
    await user.click(screen.getByRole('button', { name: 'Try again' }));

    expect(await screen.findByText(/couldn.t load the statistics/i)).toBeInTheDocument();
  });
});

describe('click counts elsewhere in the app', () => {
  it('shows each link’s clicks on the dashboard, with a way to its statistics', async () => {
    const user = userEvent.setup();
    createFakeApi({
      user: sampleUser(),
      links: [link, uniqueUrl('one0001', { clickCount: 1 }), uniqueUrl('zero001')],
      analytics: sampleAnalytics(30),
    });
    renderApp('/dashboard');

    const busy = (await screen.findByRole('link', { name: 'https://sho.rt/stat001' })).closest(
      'li',
    );
    expect(busy).toHaveTextContent('12 clicks');
    expect(
      screen.getByRole('link', { name: 'https://sho.rt/one0001' }).closest('li'),
    ).toHaveTextContent('1 click');
    expect(
      screen.getByRole('link', { name: 'https://sho.rt/zero001' }).closest('li'),
    ).toHaveTextContent('0 clicks');

    await user.click(screen.getByRole('link', { name: 'View statistics for link stat001' }));
    expect(
      await screen.findByRole('heading', { name: 'https://sho.rt/stat001' }),
    ).toBeInTheDocument();
  });

  it('adds a total-clicks card to the dashboard summary', async () => {
    createFakeApi({
      user: sampleUser(),
      links: [link, uniqueUrl('one0001', { clickCount: 1 })],
    });
    renderApp('/dashboard');

    const summary = await screen.findByLabelText('Link summary');
    await vi.waitFor(() => {
      expect(within(summary).getByText('Total clicks').parentElement).toHaveTextContent('13');
    });
  });

  it('shows click counts to guests on the home page', async () => {
    createFakeApi({ links: [uniqueUrl('guest01', { clickCount: 7 })] });
    renderApp('/');

    const item = (await screen.findByRole('link', { name: 'https://sho.rt/guest01' })).closest(
      'li',
    );
    expect(item).toHaveTextContent('7 clicks');
  });
});
