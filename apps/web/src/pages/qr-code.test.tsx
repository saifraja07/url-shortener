import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { AppRoutes } from '../app/app';
import { createFakeApi, sampleUser } from '../test/fake-api';
import { jsonResponse } from '../test/fetch-stub';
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

const link = uniqueUrl('qr00001');
const qrImage = () => screen.queryByRole('img', { name: `QR code for ${link.shortUrl}` });

describe('QR code on the landing page', () => {
  it('is offered for a freshly created link and loads only once opened', async () => {
    const user = userEvent.setup();
    createFakeApi({}, () => ({
      'POST /api/v1/urls': () => jsonResponse({ data: link }, 201),
    }));
    renderApp('/');

    await user.type(screen.getByLabelText('Long URL to shorten'), 'https://example.com/page');
    await user.click(screen.getByRole('button', { name: 'Shorten' }));
    const result = await screen.findByRole('region', { name: 'Your short link is ready' });
    expect(qrImage()).not.toBeInTheDocument();

    await user.click(within(result).getByRole('button', { name: 'Show QR code for link qr00001' }));

    expect(qrImage()).toHaveAttribute('src', `/api/v1/urls/${link.id}/qr?format=svg&size=256`);
  });

  it('can be shown and hidden from the recent links', async () => {
    const user = userEvent.setup();
    createFakeApi({ links: [link, uniqueUrl('other01')] });
    renderApp('/');
    const toggle = await screen.findByRole('button', { name: 'Show QR code for link qr00001' });
    expect(toggle).toHaveAttribute('aria-expanded', 'false');

    await user.click(toggle);
    expect(qrImage()).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Hide QR code for link qr00001' })).toHaveAttribute(
      'aria-expanded',
      'true',
    );
    // Opening one link's code does not open another's.
    expect(screen.queryByRole('img', { name: /other01/ })).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Hide QR code for link qr00001' }));
    expect(qrImage()).not.toBeInTheDocument();
  });
});

describe('QR code on the dashboard and details page', () => {
  it('can be opened from a link on the dashboard', async () => {
    const user = userEvent.setup();
    createFakeApi({ user: sampleUser(), links: [link] });
    renderApp('/dashboard');

    await user.click(await screen.findByRole('button', { name: 'Show QR code for link qr00001' }));

    expect(qrImage()).toHaveAttribute('src', expect.stringContaining(`/api/v1/urls/${link.id}/qr`));
  });

  it('is always shown on the link details page', async () => {
    createFakeApi({ user: sampleUser(), links: [link] });
    renderApp(`/dashboard/links/${link.id}`);

    const section = await screen.findByRole('region', { name: 'QR code' });
    expect(
      within(section).getByRole('img', { name: `QR code for ${link.shortUrl}` }),
    ).toBeInTheDocument();
    expect(within(section).getByText(/scan with a phone camera/i)).toBeInTheDocument();
  });
});

describe('QR code downloads and failures', () => {
  async function openOnDetailsPage() {
    createFakeApi({ user: sampleUser(), links: [link] });
    renderApp(`/dashboard/links/${link.id}`);
    return within(await screen.findByRole('region', { name: 'QR code' }));
  }

  it('offers SVG and PNG downloads with sensible filenames', async () => {
    const section = await openOnDetailsPage();

    const svg = section.getByRole('link', { name: 'Download SVG QR code for link qr00001' });
    const png = section.getByRole('link', { name: 'Download PNG QR code for link qr00001' });

    expect(svg).toHaveAttribute('href', `/api/v1/urls/${link.id}/qr?format=svg&download=1`);
    expect(svg).toHaveAttribute('download', 'qr-qr00001.svg');
    // The PNG download is large enough to print.
    expect(png).toHaveAttribute(
      'href',
      `/api/v1/urls/${link.id}/qr?format=png&size=1024&download=1`,
    );
    expect(png).toHaveAttribute('download', 'qr-qr00001.png');
  });

  it('explains when the image fails to load and lets the user retry', async () => {
    const user = userEvent.setup();
    const section = await openOnDetailsPage();

    fireEvent.error(section.getByRole('img', { name: `QR code for ${link.shortUrl}` }));

    expect(await screen.findByRole('alert')).toHaveTextContent(/couldn.t load the qr code/i);
    expect(screen.queryByRole('img', { name: /QR code for/ })).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Try again' }));
    expect(screen.getByRole('img', { name: `QR code for ${link.shortUrl}` })).toBeInTheDocument();
  });
});
