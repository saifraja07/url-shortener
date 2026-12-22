import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { AppRoutes } from '../app/app';
import { createFakeApi, sampleUser } from '../test/fake-api';
import { errorResponse, type StubbedRequest } from '../test/fetch-stub';
import { sampleSession } from '../test/sample-data';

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
const NEW_PASSWORD = 'a-brand-new-passphrase';
const is = (method: string, suffix: string) => (request: StubbedRequest) =>
  request.method === method && request.url.endsWith(suffix);

function signedIn(extra: Parameters<typeof createFakeApi>[0] = {}) {
  return createFakeApi({
    user: sampleUser(),
    sessions: [sampleSession({ deviceLabel: 'Safari on iOS', isCurrent: true })],
    ...extra,
  });
}

describe('settings access', () => {
  it('sends signed-out visitors to the login page', async () => {
    createFakeApi();
    renderApp('/settings');

    expect(await screen.findByRole('heading', { name: 'Welcome back' })).toBeInTheDocument();
  });

  it('is reachable from the header', async () => {
    signedIn();
    renderApp('/');

    expect(await screen.findByRole('link', { name: 'Settings' })).toHaveAttribute(
      'href',
      '/settings',
    );
  });
});

describe('profile', () => {
  it('starts with the current name and email, and no password field', async () => {
    signedIn();
    renderApp('/settings');

    const form = await screen.findByRole('form', { name: 'Profile' });
    expect(within(form).getByLabelText('Name (optional)')).toHaveValue('Ada');
    expect(within(form).getByLabelText('Email')).toHaveValue('ada@example.com');
    expect(within(form).queryByLabelText('Current password')).not.toBeInTheDocument();
  });

  it('saves a new name without a password and updates the header', async () => {
    const user = userEvent.setup();
    const api = signedIn();
    renderApp('/settings');
    const form = await screen.findByRole('form', { name: 'Profile' });

    const name = within(form).getByLabelText('Name (optional)');
    await user.clear(name);
    await user.type(name, 'Ada Lovelace');
    await user.click(within(form).getByRole('button', { name: 'Save profile' }));

    expect(await within(form).findByText('Profile saved.')).toBeInTheDocument();
    expect(api.requests.find(is('PATCH', '/users/me'))?.body).toEqual({
      displayName: 'Ada Lovelace',
    });
    expect(
      await screen.findByText('Ada Lovelace', { selector: 'header span' }),
    ).toBeInTheDocument();
  });

  it('clears the name by sending null', async () => {
    const user = userEvent.setup();
    const api = signedIn();
    renderApp('/settings');
    const form = await screen.findByRole('form', { name: 'Profile' });

    await user.clear(within(form).getByLabelText('Name (optional)'));
    await user.click(within(form).getByRole('button', { name: 'Save profile' }));

    await within(form).findByText('Profile saved.');
    expect(api.requests.find(is('PATCH', '/users/me'))?.body).toEqual({ displayName: null });
  });

  it('says so, and sends nothing, when nothing changed', async () => {
    const user = userEvent.setup();
    const api = signedIn();
    renderApp('/settings');
    const form = await screen.findByRole('form', { name: 'Profile' });

    await user.click(within(form).getByRole('button', { name: 'Save profile' }));

    expect(await within(form).findByText('No changes to save.')).toBeInTheDocument();
    expect(api.requests.some(is('PATCH', '/users/me'))).toBe(false);
  });

  it('asks for the current password only once the email is being changed', async () => {
    const user = userEvent.setup();
    const api = signedIn();
    renderApp('/settings');
    const form = await screen.findByRole('form', { name: 'Profile' });

    const email = within(form).getByLabelText('Email');
    await user.clear(email);
    await user.type(email, 'new@example.com');
    expect(within(form).getByLabelText('Current password')).toBeInTheDocument();

    await user.click(within(form).getByRole('button', { name: 'Save profile' }));
    expect(
      await within(form).findByText('Enter your current password', { selector: '[role="alert"]' }),
    ).toBeInTheDocument();
    expect(within(form).getByLabelText('Current password')).toHaveAttribute('aria-invalid', 'true');
    expect(api.requests.some(is('PATCH', '/users/me'))).toBe(false);

    await user.type(within(form).getByLabelText('Current password'), PASSWORD);
    await user.click(within(form).getByRole('button', { name: 'Save profile' }));

    expect(await within(form).findByText('Profile saved.')).toBeInTheDocument();
    expect(api.requests.find(is('PATCH', '/users/me'))?.body).toEqual({
      email: 'new@example.com',
      currentPassword: PASSWORD,
    });
    // The password field goes away again, and its content is not kept around.
    expect(within(form).queryByLabelText('Current password')).not.toBeInTheDocument();
  });

  it.each([
    [
      'a wrong password, on the password field',
      () =>
        errorResponse(400, 'VALIDATION_FAILED', 'Request validation failed.', [
          { path: 'currentPassword', message: 'Incorrect password' },
        ]),
      'Incorrect password',
    ],
    [
      'an email that is taken, on the email field',
      () =>
        errorResponse(
          409,
          'EMAIL_ALREADY_REGISTERED',
          'An account with this email already exists.',
        ),
      'An account with this email already exists.',
    ],
  ])('shows %s', async (_label, failure, message) => {
    const user = userEvent.setup();
    createFakeApi({ user: sampleUser(), sessions: [] }, () => ({
      'PATCH /api/v1/users/me': failure,
    }));
    renderApp('/settings');
    const form = await screen.findByRole('form', { name: 'Profile' });

    const email = within(form).getByLabelText('Email');
    await user.clear(email);
    await user.type(email, 'new@example.com');
    await user.type(within(form).getByLabelText('Current password'), PASSWORD);
    await user.click(within(form).getByRole('button', { name: 'Save profile' }));

    expect(await within(form).findByText(message)).toBeInTheDocument();
  });
});

describe('password', () => {
  async function openPasswordForm() {
    return within(await screen.findByRole('form', { name: 'Change password' }));
  }

  async function fill(
    form: Awaited<ReturnType<typeof openPasswordForm>>,
    user: ReturnType<typeof userEvent.setup>,
    values: { current?: string; next?: string; confirm?: string },
  ) {
    if (values.current) await user.type(form.getByLabelText('Current password'), values.current);
    if (values.next) await user.type(form.getByLabelText('New password'), values.next);
    if (values.confirm)
      await user.type(form.getByLabelText('Confirm new password'), values.confirm);
    await user.click(form.getByRole('button', { name: 'Change password' }));
  }

  it.each([
    [
      'a mismatched confirmation',
      { current: PASSWORD, next: NEW_PASSWORD, confirm: 'different-passphrase' },
      'The passwords do not match',
    ],
    [
      'a too-short new password',
      { current: PASSWORD, next: 'short', confirm: 'short' },
      /at least 10 characters/i,
    ],
    [
      'reusing the current password',
      { current: PASSWORD, next: PASSWORD, confirm: PASSWORD },
      /different from your current one/i,
    ],
    [
      'a missing current password',
      { next: NEW_PASSWORD, confirm: NEW_PASSWORD },
      'Enter your current password',
    ],
  ])('rejects %s in the browser without calling the API', async (_label, values, message) => {
    const user = userEvent.setup();
    const api = signedIn();
    renderApp('/settings');
    const form = await openPasswordForm();

    await fill(form, user, values);

    expect(await form.findByText(message, { selector: '[role="alert"]' })).toBeInTheDocument();
    expect(api.requests.some(is('POST', '/users/me/password'))).toBe(false);
  });

  it('changes the password, tells the user other devices were signed out, and clears the fields', async () => {
    const user = userEvent.setup();
    const api = signedIn({
      sessions: [
        sampleSession({ isCurrent: true }),
        sampleSession({ deviceLabel: 'Firefox on Linux' }),
      ],
    });
    api.state.sessions = [
      sampleSession({ isCurrent: true }),
      sampleSession({ deviceLabel: 'Firefox on Linux' }),
    ];
    renderApp('/settings');
    const form = await openPasswordForm();
    await screen.findByText('Firefox on Linux');

    // The server signs the other devices out; the list must catch up.
    api.state.sessions = api.state.sessions.filter((session) => session.isCurrent);
    await fill(form, user, { current: PASSWORD, next: NEW_PASSWORD, confirm: NEW_PASSWORD });

    expect(await form.findByText(/other devices have been signed out/i)).toBeInTheDocument();
    expect(api.requests.find(is('POST', '/users/me/password'))?.body).toEqual({
      currentPassword: PASSWORD,
      newPassword: NEW_PASSWORD,
    });
    expect(form.getByLabelText('Current password')).toHaveValue('');
    expect(form.getByLabelText('New password')).toHaveValue('');
    await vi.waitFor(() => {
      expect(screen.queryByText('Firefox on Linux')).not.toBeInTheDocument();
    });
  });

  it('shows a wrong current password on that field', async () => {
    const user = userEvent.setup();
    createFakeApi({ user: sampleUser(), sessions: [] }, () => ({
      'POST /api/v1/users/me/password': () =>
        errorResponse(400, 'VALIDATION_FAILED', 'Request validation failed.', [
          { path: 'currentPassword', message: 'Incorrect password' },
        ]),
    }));
    renderApp('/settings');
    const form = await openPasswordForm();

    await fill(form, user, {
      current: 'wrong-password-1',
      next: NEW_PASSWORD,
      confirm: NEW_PASSWORD,
    });

    expect(await form.findByText('Incorrect password')).toBeInTheDocument();
    expect(form.getByLabelText('Current password')).toHaveAttribute('aria-invalid', 'true');
  });
});

describe('devices', () => {
  const phone = sampleSession({ deviceLabel: 'Safari on iOS' });
  const laptop = sampleSession({ deviceLabel: 'Firefox on Linux' });
  const mac = sampleSession({ deviceLabel: 'Chrome on macOS', isCurrent: true });

  it('lists devices and marks this one', async () => {
    signedIn({ sessions: [mac, phone, laptop] });
    renderApp('/settings');

    const section = within(await screen.findByRole('region', { name: 'Devices' }));
    expect(await section.findByText('Safari on iOS')).toBeInTheDocument();
    expect(section.getAllByRole('listitem')).toHaveLength(3);
    expect(section.getAllByText('This device')).toHaveLength(1);
    expect(section.getByText('Chrome on macOS').closest('li')).toHaveTextContent('This device');
  });

  it('signs out one other device', async () => {
    const user = userEvent.setup();
    const api = signedIn({ sessions: [mac, phone, laptop] });
    renderApp('/settings');
    await screen.findByText('Safari on iOS');

    await user.click(screen.getByRole('button', { name: /^Sign out Safari on iOS/ }));

    await vi.waitFor(() => {
      expect(screen.queryByText('Safari on iOS')).not.toBeInTheDocument();
    });
    expect(api.requests.filter(is('DELETE', `/sessions/${phone.id}`))).toHaveLength(1);
    expect(screen.getByText('Firefox on Linux')).toBeInTheDocument();
  });

  it('signs out all other devices at once, and only offers that when there are others', async () => {
    const user = userEvent.setup();
    const api = signedIn({ sessions: [mac, phone, laptop] });
    renderApp('/settings');
    await screen.findByText('Safari on iOS');

    await user.click(screen.getByRole('button', { name: 'Sign out all other devices' }));

    await vi.waitFor(() => {
      expect(
        screen.getAllByRole('listitem').filter((item) => item.textContent.includes('Last active')),
      ).toHaveLength(1);
    });
    expect(api.requests.filter(is('DELETE', '/auth/sessions'))).toHaveLength(1);
    expect(
      screen.queryByRole('button', { name: 'Sign out all other devices' }),
    ).not.toBeInTheDocument();
  });

  it('signs the user out of the app when they sign out this device', async () => {
    const user = userEvent.setup();
    signedIn({ sessions: [mac, phone] });
    renderApp('/settings');
    await screen.findByText('Chrome on macOS');

    await user.click(screen.getByRole('button', { name: /^Sign out Chrome on macOS/ }));

    expect(await screen.findByRole('heading', { name: 'Welcome back' })).toBeInTheDocument();
  });

  it('offers a retry when the devices cannot be loaded', async () => {
    createFakeApi({ user: sampleUser() }, () => ({
      'GET /api/v1/auth/sessions': () =>
        errorResponse(500, 'INTERNAL_ERROR', 'Something went wrong.'),
    }));
    renderApp('/settings');

    expect(await screen.findByText(/couldn.t load your devices/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Try again' })).toBeInTheDocument();
  });
});

describe('deleting the account', () => {
  async function openDeleteForm(user: ReturnType<typeof userEvent.setup>) {
    await user.click(await screen.findByRole('button', { name: 'Delete account…' }));
    return within(screen.getByRole('form', { name: 'Delete account' }));
  }

  it('hides the form until asked, explains the consequences, and can be cancelled', async () => {
    const user = userEvent.setup();
    const api = signedIn();
    renderApp('/settings');

    expect(screen.queryByRole('form', { name: 'Delete account' })).not.toBeInTheDocument();
    const form = await openDeleteForm(user);
    expect(form.getByText(/stop working immediately/i)).toBeInTheDocument();

    await user.click(form.getByRole('button', { name: 'Cancel' }));

    expect(screen.queryByRole('form', { name: 'Delete account' })).not.toBeInTheDocument();
    expect(api.requests.some(is('DELETE', '/users/me'))).toBe(false);
  });

  it('cannot be submitted until the user confirms they understand', async () => {
    const user = userEvent.setup();
    signedIn();
    renderApp('/settings');
    const form = await openDeleteForm(user);

    expect(form.getByRole('button', { name: 'Delete my account permanently' })).toBeDisabled();
    await user.click(form.getByRole('checkbox'));
    expect(form.getByRole('button', { name: 'Delete my account permanently' })).toBeEnabled();
  });

  it('requires the password', async () => {
    const user = userEvent.setup();
    const api = signedIn();
    renderApp('/settings');
    const form = await openDeleteForm(user);

    await user.click(form.getByRole('checkbox'));
    await user.click(form.getByRole('button', { name: 'Delete my account permanently' }));

    expect(await form.findByText('Enter your password')).toBeInTheDocument();
    expect(api.requests.some(is('DELETE', '/users/me'))).toBe(false);
  });

  it('shows a wrong password on the field and keeps the account', async () => {
    const user = userEvent.setup();
    createFakeApi({ user: sampleUser(), sessions: [] }, () => ({
      'DELETE /api/v1/users/me': () =>
        errorResponse(400, 'VALIDATION_FAILED', 'Request validation failed.', [
          { path: 'password', message: 'Incorrect password' },
        ]),
    }));
    renderApp('/settings');
    const form = await openDeleteForm(user);

    await user.type(form.getByLabelText('Confirm with your password'), 'wrong-password-1');
    await user.click(form.getByRole('checkbox'));
    await user.click(form.getByRole('button', { name: 'Delete my account permanently' }));

    expect(await form.findByText('Incorrect password')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Settings' })).toBeInTheDocument();
  });

  it('deletes the account and returns to the signed-out home page', async () => {
    const user = userEvent.setup();
    const api = signedIn();
    renderApp('/settings');
    const form = await openDeleteForm(user);

    await user.type(form.getByLabelText('Confirm with your password'), PASSWORD);
    await user.click(form.getByRole('checkbox'));
    await user.click(form.getByRole('button', { name: 'Delete my account permanently' }));

    expect(
      await screen.findByRole('heading', { name: 'Make long links short.' }),
    ).toBeInTheDocument();
    expect(await screen.findByRole('link', { name: 'Log in' })).toBeInTheDocument();
    expect(api.requests.find(is('DELETE', '/users/me'))?.body).toEqual({ password: PASSWORD });
    expect(screen.queryByRole('button', { name: 'Log out' })).not.toBeInTheDocument();
  });
});
