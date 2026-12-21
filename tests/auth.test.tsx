import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { api } from '@/api/client';
import { session } from '@/api/session';
import { mockApi, renderApp } from './helpers';

const tokens = {
  access_token: 'access-1',
  access_token_expires_in: 900,
  refresh_token: 'refresh-1',
  refresh_token_expires_at: '2027-01-01T00:00:00.000Z',
};
const admin = {
  id: '81ce0a6a-a598-4e86-b333-cf6d2f678b95',
  name: 'Rakib',
  email: 'admin@ballbandars.com',
};

beforeEach(() => localStorage.clear());
afterEach(() => vi.unstubAllGlobals());

async function fillSignIn(password: string) {
  const user = userEvent.setup();
  await user.type(screen.getByLabelText('Email'), 'admin@ballbandars.com');
  await user.type(screen.getByLabelText('Password'), password);
  await user.click(screen.getByRole('button', { name: 'Sign in' }));
  return user;
}

it('sends a signed-out admin to Sign in', async () => {
  const router = renderApp('/');
  await screen.findByRole('heading', { name: 'Welcome back' });
  expect(router.state.location.pathname).toBe('/sign-in');
});

it('shows the wrong password message under the password (00c)', async () => {
  mockApi({
    '/admin/auth/sign-in': [
      {
        status: 401,
        body: {
          code: 'invalid_credentials',
          message: 'Email or password is incorrect. Try again.',
        },
      },
    ],
  });
  renderApp('/sign-in');
  await fillSignIn('wrong-pass1');

  expect(
    await screen.findByText('Email or password is incorrect. Try again.'),
  ).toBeVisible();
  expect(screen.getByLabelText('Password')).toHaveAttribute(
    'aria-invalid',
    'true',
  );
  expect(session.isSignedIn()).toBe(false);
});

it('keeps Sign in off while the account is locked', async () => {
  mockApi({
    '/admin/auth/sign-in': [
      {
        status: 429,
        body: {
          code: 'sign_in_locked',
          message: 'Too many attempts. Try again in 15 minutes.',
          details: {
            locked_until: new Date(Date.now() + 15 * 60_000).toISOString(),
            retry_after_seconds: 900,
          },
        },
      },
    ],
  });
  renderApp('/sign-in');
  await fillSignIn('Bb-admin2026');

  expect(
    await screen.findByText('Too many attempts. Try again in 15 minutes.'),
  ).toBeVisible();
  expect(screen.getByRole('button', { name: 'Sign in' })).toBeDisabled();
});

it('signs in, saves the session and opens the app', async () => {
  mockApi({
    '/admin/auth/sign-in': [{ status: 200, body: { ...tokens, admin } }],
    '/admin/auth/me': [{ status: 200, body: admin }],
  });
  const router = renderApp('/sign-in');
  await fillSignIn('Bb-admin2026');

  await waitFor(() => expect(router.state.location.pathname).toBe('/'));
  expect(session.refreshToken()).toBe('refresh-1');
  expect(await screen.findByText('Rakib')).toBeVisible();
});

const settings = {
  admin_account: { ...admin, notification_email: admin.email },
  payments: {
    stripe_status: 'connected',
    payout_bank: 'Mercury',
    stripe_dashboard_url: 'https://dashboard.stripe.com',
  },
};
const signedIn = { status: 200, body: { ...tokens, admin } };
const unread = { status: 200, body: { unread_count: 0, unread_label: null } };

it('after Sign out, the next Sign in opens the dashboard, not the page left', async () => {
  session.save({ access_token: 'access-1', refresh_token: 'refresh-1' });
  mockApi({
    '/admin/auth/me': [
      { status: 200, body: admin },
      { status: 200, body: admin },
    ],
    '/admin/settings': [{ status: 200, body: settings }],
    '/admin/notifications/unread-count': [unread, unread],
    '/admin/auth/sign-out': [{ status: 204 }],
    '/admin/auth/sign-in': [signedIn],
  });
  const router = renderApp('/settings');
  await screen.findByText('Mercury');
  await userEvent.click(
    within(screen.getByRole('main')).getByRole('button', { name: 'Sign out' }),
  );
  await screen.findByRole('heading', { name: 'Welcome back' });

  await fillSignIn('Bb-admin2026');

  await waitFor(() => expect(router.state.location.pathname).toBe('/'));
});

it('when the session ends, Sign in comes back to the same page', async () => {
  session.save({ access_token: 'expired', refresh_token: 'used' });
  const ended = {
    status: 401,
    body: { code: 'unauthenticated', message: 'Sign in again.' },
  };
  mockApi({
    '/admin/auth/me': [ended, { status: 200, body: admin }],
    '/admin/settings': [ended, { status: 200, body: settings }],
    '/admin/notifications/unread-count': [ended, unread],
    '/admin/auth/refresh': [
      {
        status: 401,
        body: { code: 'refresh_token_reused', message: 'Sign in again.' },
      },
    ],
    '/admin/auth/sign-in': [signedIn],
  });
  const router = renderApp('/settings?tab=account');
  await screen.findByRole('heading', { name: 'Welcome back' });

  await fillSignIn('Bb-admin2026');

  await waitFor(() => expect(router.state.location.pathname).toBe('/settings'));
  expect(router.state.location.search).toBe('?tab=account');
  expect(await screen.findByText('Mercury')).toBeVisible();
});

it('shows and hides the password with the eye (00b)', async () => {
  renderApp('/sign-in');
  const user = userEvent.setup();
  const password = await screen.findByLabelText('Password');

  expect(password).toHaveAttribute('type', 'password');
  await user.click(screen.getByRole('button', { name: 'Show password' }));
  expect(password).toHaveAttribute('type', 'text');
  await user.click(screen.getByRole('button', { name: 'Hide password' }));
  expect(password).toHaveAttribute('type', 'password');
});

it('refreshes once on a 401 and sends the call again with the new token', async () => {
  session.save({ access_token: 'expired', refresh_token: 'refresh-1' });
  const fetchMock = mockApi({
    '/admin/auth/me': [
      {
        status: 401,
        body: { code: 'unauthenticated', message: 'Sign in again.' },
      },
      { status: 200, body: admin },
    ],
    '/admin/auth/refresh': [
      {
        status: 200,
        body: {
          ...tokens,
          access_token: 'access-2',
          refresh_token: 'refresh-2',
        },
      },
    ],
  });

  const { data } = await api.GET('/admin/auth/me');

  expect(data).toEqual(admin);
  expect(session.refreshToken()).toBe('refresh-2');
  const retried = fetchMock.mock.calls.at(-1)![0] as Request;
  expect(retried.headers.get('Authorization')).toBe('Bearer access-2');
});

it('ends the session when the refresh token is refused', async () => {
  session.save({ access_token: 'expired', refresh_token: 'used' });
  mockApi({
    '/admin/auth/me': [
      {
        status: 401,
        body: { code: 'unauthenticated', message: 'Sign in again.' },
      },
    ],
    '/admin/auth/refresh': [
      {
        status: 401,
        body: { code: 'refresh_token_reused', message: 'Sign in again.' },
      },
    ],
  });

  const { response } = await api.GET('/admin/auth/me');

  expect(response.status).toBe(401);
  expect(session.isSignedIn()).toBe(false);
});

it('sends a reset link and shows Check your email (00d to 00e)', async () => {
  mockApi({
    '/admin/auth/forgot-password': [
      {
        status: 202,
        body: { email: 'admin@ballbandars.com', expires_in_minutes: 60 },
      },
    ],
  });
  renderApp('/forgot-password');
  const user = userEvent.setup();
  await user.type(
    await screen.findByLabelText('Email'),
    'admin@ballbandars.com',
  );
  await user.click(screen.getByRole('button', { name: 'Send reset link' }));

  expect(
    await screen.findByRole('heading', { name: 'Check your email' }),
  ).toBeVisible();
  expect(screen.getByText(/The link expires in 60 minutes/)).toBeVisible();
});

it('shows the expired screen for an old reset link (00h)', async () => {
  mockApi({
    '/admin/auth/password-reset/verify': [
      {
        status: 410,
        body: {
          code: 'reset_link_expired',
          message:
            'Reset links work for 60 minutes. Send a new one to admin@ballbandars.com.',
          details: { email: 'admin@ballbandars.com' },
        },
      },
    ],
  });
  renderApp('/reset-password?token=old');

  expect(
    await screen.findByRole('heading', { name: 'This link has expired' }),
  ).toBeVisible();
  expect(screen.getByRole('button', { name: 'Send a new link' })).toBeEnabled();
});

it('sets a new password, then shows Sign in with the toast (00f to 00g)', async () => {
  session.save({ access_token: 'a', refresh_token: 'r' });
  mockApi({
    '/admin/auth/password-reset/verify': [
      {
        status: 200,
        body: {
          email: 'admin@ballbandars.com',
          expires_at: '2027-01-01T00:00:00.000Z',
        },
      },
    ],
    '/admin/auth/password-reset': [
      {
        status: 200,
        body: { message: 'Password updated. Sign in with your new password.' },
      },
    ],
  });
  const router = renderApp('/reset-password?token=good');
  const user = userEvent.setup();
  await user.type(await screen.findByLabelText('New password'), 'NewPass2027');
  await user.type(screen.getByLabelText('Confirm new password'), 'NewPass2027');
  await user.click(screen.getByRole('button', { name: 'Update password' }));

  expect(
    await screen.findByText(
      'Password updated. Sign in with your new password.',
    ),
  ).toBeVisible();
  expect(router.state.location.pathname).toBe('/sign-in');
  expect(session.isSignedIn()).toBe(false);
});
