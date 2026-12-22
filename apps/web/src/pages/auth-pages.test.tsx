import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { AppRoutes } from '../app/app';
import { createFakeApi, sampleUser } from '../test/fake-api';
import { errorResponse, jsonResponse } from '../test/fetch-stub';
import { sampleUrl } from '../test/sample-data';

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

const PASSWORD = 'correct-horse-battery';

async function fillLogin(
  user: ReturnType<typeof userEvent.setup>,
  email: string,
  password: string,
) {
  if (email) await user.type(screen.getByLabelText('Email'), email);
  if (password) await user.type(screen.getByLabelText('Password'), password);
  await user.click(screen.getByRole('button', { name: 'Log in' }));
}

describe('login page', () => {
  it('validates in the browser without calling the API', async () => {
    const user = userEvent.setup();
    const api = createFakeApi();
    renderApp('/login');

    await fillLogin(user, 'not-an-email', '');

    expect(await screen.findByText('Enter a valid email address')).toBeInTheDocument();
    expect(screen.getByText('Enter your password')).toBeInTheDocument();
    expect(screen.getByLabelText('Email')).toHaveAttribute('aria-invalid', 'true');
    expect(api.requests.some((request) => request.url.endsWith('/auth/login'))).toBe(false);
  });

  it('shows a single generic message for wrong credentials and stays on the page', async () => {
    const user = userEvent.setup();
    createFakeApi({}, () => ({
      'POST /api/v1/auth/login': () =>
        errorResponse(401, 'INVALID_CREDENTIALS', 'Incorrect email or password.'),
    }));
    renderApp('/login');

    await fillLogin(user, 'ada@example.com', 'wrong-password-1');

    expect(await screen.findByRole('alert')).toHaveTextContent('Incorrect email or password.');
    expect(screen.getByRole('heading', { name: 'Welcome back' })).toBeInTheDocument();
  });

  it('signs in, sends a normalised email, and updates the header', async () => {
    const user = userEvent.setup();
    const api = createFakeApi({}, (state) => ({
      'POST /api/v1/auth/login': () => {
        state.user = sampleUser();
        return jsonResponse({ data: { user: state.user, claimedUrlCount: 0 } });
      },
    }));
    renderApp('/login');

    await fillLogin(user, '  Ada@Example.COM ', PASSWORD);

    expect(
      await screen.findByRole('heading', { name: 'Make long links short.' }),
    ).toBeInTheDocument();
    expect(await screen.findByRole('button', { name: 'Log out' })).toBeInTheDocument();
    expect(screen.getByText('Ada')).toBeInTheDocument();
    expect(api.requests.find((request) => request.url.endsWith('/auth/login'))?.body).toEqual({
      email: 'ada@example.com',
      password: PASSWORD,
    });
    expect(screen.queryByText(/we added/i)).not.toBeInTheDocument();
  });

  it('tells the user how many guest links were moved into their account', async () => {
    const user = userEvent.setup();
    createFakeApi({}, (state) => ({
      'POST /api/v1/auth/login': () => {
        state.user = sampleUser();
        state.links = [sampleUrl()];
        return jsonResponse({ data: { user: state.user, claimedUrlCount: 2 } });
      },
    }));
    renderApp('/login');

    await fillLogin(user, 'ada@example.com', PASSWORD);

    expect(await screen.findByText(/we added 2 links/i)).toBeInTheDocument();
    // The cached list was refreshed, so the claimed link shows up right away.
    expect(await screen.findByText('https://sho.rt/abc1234')).toBeInTheDocument();
  });

  it('lets the user dismiss the claimed-links notice', async () => {
    const user = userEvent.setup();
    createFakeApi({}, (state) => ({
      'POST /api/v1/auth/login': () => {
        state.user = sampleUser();
        return jsonResponse({ data: { user: state.user, claimedUrlCount: 1 } });
      },
    }));
    renderApp('/login');
    await fillLogin(user, 'ada@example.com', PASSWORD);
    expect(await screen.findByText(/we added 1 link/i)).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Dismiss' }));

    expect(screen.queryByText(/we added 1 link/i)).not.toBeInTheDocument();
  });

  it('sends people who are already signed in straight home', async () => {
    createFakeApi({ user: sampleUser() });
    renderApp('/login');

    expect(
      await screen.findByRole('heading', { name: 'Make long links short.' }),
    ).toBeInTheDocument();
  });
});

describe('register page', () => {
  async function fillRegister(
    user: ReturnType<typeof userEvent.setup>,
    values: { name?: string; email: string; password: string },
  ) {
    if (values.name) await user.type(screen.getByLabelText('Name (optional)'), values.name);
    await user.type(screen.getByLabelText('Email'), values.email);
    await user.type(screen.getByLabelText('Password'), values.password);
    await user.click(screen.getByRole('button', { name: 'Create account' }));
  }

  it('enforces the password policy in the browser', async () => {
    const user = userEvent.setup();
    const api = createFakeApi();
    renderApp('/register');

    await fillRegister(user, { email: 'ada@example.com', password: 'short' });

    expect(
      await screen.findByText(/at least 10 characters/i, { selector: '[role="alert"]' }),
    ).toBeInTheDocument();
    expect(api.requests.some((request) => request.url.endsWith('/auth/register'))).toBe(false);
  });

  it('puts an already-registered email on the email field', async () => {
    const user = userEvent.setup();
    createFakeApi({}, () => ({
      'POST /api/v1/auth/register': () =>
        errorResponse(
          409,
          'EMAIL_ALREADY_REGISTERED',
          'An account with this email already exists.',
        ),
    }));
    renderApp('/register');

    await fillRegister(user, { email: 'ada@example.com', password: PASSWORD });

    expect(
      await screen.findByText('An account with this email already exists.'),
    ).toBeInTheDocument();
    expect(screen.getByLabelText('Email')).toHaveAttribute('aria-invalid', 'true');
  });

  it('maps server-side validation details onto fields', async () => {
    const user = userEvent.setup();
    createFakeApi({}, () => ({
      'POST /api/v1/auth/register': () =>
        errorResponse(400, 'VALIDATION_FAILED', 'Request validation failed.', [
          { path: 'email', message: 'Server rejected this email' },
        ]),
    }));
    renderApp('/register');

    await fillRegister(user, { email: 'ada@example.com', password: PASSWORD });

    expect(await screen.findByText('Server rejected this email')).toBeInTheDocument();
  });

  it('creates the account, omits a blank name, and confirms the claimed link', async () => {
    const user = userEvent.setup();
    const api = createFakeApi({}, (state) => ({
      'POST /api/v1/auth/register': () => {
        state.user = sampleUser();
        return jsonResponse({ data: { user: state.user, claimedUrlCount: 1 } }, 201);
      },
    }));
    renderApp('/register');

    await fillRegister(user, { email: 'ada@example.com', password: PASSWORD });

    expect(await screen.findByText(/we added 1 link you created/i)).toBeInTheDocument();
    const body = api.requests.find((request) => request.url.endsWith('/auth/register'))?.body;
    expect(body).toEqual({ email: 'ada@example.com', password: PASSWORD });
  });

  it('explains a rate limit without losing what was typed', async () => {
    const user = userEvent.setup();
    createFakeApi({}, () => ({
      'POST /api/v1/auth/register': () => errorResponse(429, 'RATE_LIMITED', 'Too many requests.'),
    }));
    renderApp('/register');

    await fillRegister(user, { email: 'ada@example.com', password: PASSWORD });

    expect(await screen.findByRole('alert')).toHaveTextContent(/going a bit fast/i);
    expect(screen.getByLabelText('Email')).toHaveValue('ada@example.com');
  });
});

describe('session-aware header', () => {
  it('offers log in and sign up to visitors, plus a nudge to keep their links', async () => {
    createFakeApi();
    renderApp('/');

    expect(await screen.findByRole('link', { name: 'Log in' })).toHaveAttribute('href', '/login');
    expect(screen.getByRole('link', { name: 'Sign up' })).toHaveAttribute('href', '/register');
    expect(await screen.findByText(/to keep them for good/i)).toBeInTheDocument();
  });

  it('shows the signed-in user and no signup nudge', async () => {
    createFakeApi({ user: sampleUser() });
    renderApp('/');

    expect(await screen.findByRole('button', { name: 'Log out' })).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Log in' })).not.toBeInTheDocument();
    expect(screen.queryByText(/to keep them for good/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/no account needed/i)).not.toBeInTheDocument();
  });

  it('logs out, returns to the signed-out header and drops the private links', async () => {
    const user = userEvent.setup();
    const api = createFakeApi({ user: sampleUser(), links: [sampleUrl()] });
    renderApp('/');
    expect(await screen.findByText('https://sho.rt/abc1234')).toBeInTheDocument();

    api.state.links = [];
    await user.click(await screen.findByRole('button', { name: 'Log out' }));

    expect(await screen.findByRole('link', { name: 'Log in' })).toBeInTheDocument();
    expect(api.requests.some((request) => request.url.endsWith('/auth/logout'))).toBe(true);
    expect(screen.queryByText('https://sho.rt/abc1234')).not.toBeInTheDocument();
  });

  it('reports a failed logout and keeps the user signed in', async () => {
    const user = userEvent.setup();
    createFakeApi({ user: sampleUser() }, () => ({
      'POST /api/v1/auth/logout': () =>
        errorResponse(500, 'INTERNAL_ERROR', 'Something went wrong.'),
    }));
    renderApp('/');

    await user.click(await screen.findByRole('button', { name: 'Log out' }));

    expect(await screen.findByRole('alert')).toHaveTextContent(/log out/i);
    expect(screen.getByRole('button', { name: 'Log out' })).toBeInTheDocument();
  });
});

describe('routing', () => {
  it('shows a not-found page with a way home', async () => {
    createFakeApi();
    renderApp('/nope');

    expect(await screen.findByRole('heading', { name: 'Page not found' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Back to the home page' })).toHaveAttribute(
      'href',
      '/',
    );
  });
});
