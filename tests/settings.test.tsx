import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { session } from '@/api/session';
import { mockApi, renderApp } from './helpers';

const CHANGE = '/admin/settings/change-password';
const EMAIL = '/admin/settings/notification-email';
const account = { name: 'Ballbandars', email: 'admin@ballbandars.com' };
const settings = (
  payments = {},
  notification_email = 'bookings@ballbandars.com',
) => ({
  status: 200,
  body: {
    admin_account: { ...account, notification_email },
    payments: {
      stripe_status: 'connected',
      payout_bank: 'Mercury',
      stripe_dashboard_url: 'https://dashboard.stripe.com',
      ...payments,
    },
  },
});
const refused = (code: string, fields?: Record<string, string[]>) => ({
  status: 400,
  body: { code, message: 'Not possible now.', details: { fields } },
});

beforeEach(() =>
  session.save({ access_token: 'access-1', refresh_token: 'refresh-1' }),
);
afterEach(() => {
  vi.unstubAllGlobals();
  localStorage.clear();
});

function openSettings(replies: Parameters<typeof mockApi>[0] = {}) {
  const fetchMock = mockApi({
    '/admin/auth/me': [{ status: 200, body: account }],
    '/admin/notifications/unread-count': [
      { status: 200, body: { unread_count: 0 } },
    ],
    '/admin/settings': [settings()],
    ...replies,
  });
  const router = renderApp('/settings');
  const sent = (path: string) =>
    fetchMock.mock.calls
      .map(([request]) => request as Request)
      .filter((request) => new URL(request.url).pathname === path);
  return { router, sent };
}

/** Opens the pop-up, fills it in and sends it. */
async function changePassword(current: string, next: string, confirm = next) {
  const user = userEvent.setup();
  await user.click(screen.getByRole('button', { name: 'Change password' }));
  await user.type(screen.getByLabelText('Current password'), current);
  await user.type(screen.getByLabelText('New password'), next);
  await user.type(screen.getByLabelText('Confirm new password'), confirm);
  await user.click(screen.getByRole('button', { name: 'Update password' }));
}

it('shows the account and the payment setup (23a)', async () => {
  openSettings();
  const admin = await screen.findByRole('region', { name: 'Admin account' });
  expect(within(admin).getByText('Ballbandars')).toBeVisible();
  expect(within(admin).getByText('admin@ballbandars.com')).toBeVisible();
  expect(within(admin).getByText('Used to sign in')).toBeVisible();
  expect(within(admin).getByText('bookings@ballbandars.com')).toBeVisible();
  expect(
    within(admin).getByText('Booking notifications go here'),
  ).toBeVisible();

  const payments = screen.getByRole('region', { name: 'Payments' });
  expect(within(payments).getByText('Connected')).toBeVisible();
  expect(within(payments).getByText('Mercury')).toBeVisible();
  expect(
    within(payments).getByText('Stripe pays out to your Mercury account'),
  ).toBeVisible();
  const link = within(payments).getByRole('link', {
    name: 'Open Stripe dashboard',
  });
  expect(link).toHaveAttribute('href', 'https://dashboard.stripe.com');
  expect(link).toHaveAttribute('target', '_blank');
});

it('says when Stripe is not connected', async () => {
  openSettings({
    '/admin/settings': [settings({ stripe_status: 'not_connected' })],
  });
  expect(await screen.findByText('Not connected')).toBeVisible();
  expect(screen.queryByText('Connected')).not.toBeInTheDocument();
});

it('offers to try again when the settings do not load', async () => {
  openSettings({
    '/admin/settings': [
      { status: 500, body: { code: 'internal', message: 'Server error.' } },
      settings(),
    ],
  });
  expect(await screen.findByRole('alert')).toHaveTextContent('Server error.');
  await userEvent.click(screen.getByRole('button', { name: 'Try again' }));
  expect(await screen.findByText('Mercury')).toBeVisible();
});

it('changes the password and stays signed in (23b, 23d)', async () => {
  const { router, sent } = openSettings({
    [CHANGE]: [
      {
        status: 200,
        body: {
          message: 'Password updated',
          access_token: 'access-2',
          refresh_token: 'refresh-2',
        },
      },
    ],
  });
  await changePassword('OldPass2026', 'NewPass2027');

  expect(await screen.findByText('Password updated')).toBeVisible();
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  expect(session.accessToken()).toBe('access-2');
  expect(session.refreshToken()).toBe('refresh-2');
  expect(router.state.location.pathname).toBe('/settings');
  await expect(sent(CHANGE)[0]!.json()).resolves.toEqual({
    current_password: 'OldPass2026',
    new_password: 'NewPass2027',
    confirm_password: 'NewPass2027',
  });
});

it('marks a wrong current password and keeps what was typed (23c)', async () => {
  openSettings({
    [CHANGE]: [
      refused('current_password_incorrect', {
        current_password: ['Current password is incorrect.'],
      }),
    ],
  });
  await changePassword('wrong-pass1', 'NewPass2027');

  expect(
    await screen.findByText('Current password is incorrect.'),
  ).toBeVisible();
  const current = screen.getByLabelText('Current password');
  expect(current).toBeInvalid();
  expect(current).toHaveAccessibleDescription('Current password is incorrect.');
  expect(screen.getByLabelText('New password')).toHaveValue('NewPass2027');
  expect(screen.getByLabelText('New password')).not.toHaveAttribute(
    'aria-invalid',
  );
  expect(session.accessToken()).toBe('access-1');
});

it('shows the rule and a mismatch under their own fields', async () => {
  openSettings({
    [CHANGE]: [
      refused('validation_failed', {
        new_password: ['Use at least 8 characters, with one number.'],
        confirm_password: ['Passwords do not match.'],
      }),
    ],
  });
  await changePassword('OldPass2026', 'short', 'other');

  expect(await screen.findByText('Passwords do not match.')).toBeVisible();
  expect(screen.getByLabelText('New password')).toHaveAccessibleDescription(
    'Use at least 8 characters, with one number.',
  );
  expect(
    screen.queryByText('At least 8 characters, with one number.'),
  ).not.toBeInTheDocument();
});

it('shows any other problem in the pop-up, which stays open', async () => {
  openSettings({ [CHANGE]: [refused('rate_limited')] });
  await changePassword('OldPass2026', 'NewPass2027');
  expect(await screen.findByText('Not possible now.')).toBeVisible();
  expect(screen.getByRole('dialog')).toBeVisible();
});

it('asks for every field first, and Cancel sends nothing', async () => {
  const { sent } = openSettings();
  const user = userEvent.setup();
  await user.click(screen.getByRole('button', { name: 'Change password' }));
  await user.click(screen.getByRole('button', { name: 'Update password' }));
  expect(screen.getByLabelText('Current password')).toBeInvalid();
  await user.click(screen.getByRole('button', { name: 'Cancel' }));
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  expect(sent(CHANGE)).toHaveLength(0);
});

/** Opens the notification email pop-up and sends the address typed in. */
async function changeEmail(email: string) {
  const user = userEvent.setup();
  await user.click(
    await screen.findByRole('button', { name: 'Change notification email' }),
  );
  const field = screen.getByLabelText('Notification email');
  expect(field).toHaveValue('bookings@ballbandars.com');
  await user.clear(field);
  await user.type(field, email);
  await user.click(screen.getByRole('button', { name: 'Save email' }));
}

it('changes the notification email; the sign-in email stays', async () => {
  const { sent } = openSettings({
    '/admin/settings': [settings(), settings({}, 'coach@ballbandars.com')],
    [EMAIL]: [
      {
        status: 200,
        body: {
          message: 'Booking notifications now go to coach@ballbandars.com',
          notification_email: 'coach@ballbandars.com',
        },
      },
    ],
  });
  await changeEmail('coach@ballbandars.com');

  expect(
    await screen.findByText(
      'Booking notifications now go to coach@ballbandars.com',
    ),
  ).toBeVisible();
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  const admin = screen.getByRole('region', { name: 'Admin account' });
  expect(await within(admin).findByText('coach@ballbandars.com')).toBeVisible();
  expect(within(admin).getByText('admin@ballbandars.com')).toBeVisible();
  expect(sent(EMAIL)[0]!.method).toBe('PUT');
  await expect(sent(EMAIL)[0]!.json()).resolves.toEqual({
    notification_email: 'coach@ballbandars.com',
  });
});

it('shows a refused address under the field, and the pop-up stays open', async () => {
  openSettings({
    [EMAIL]: [
      refused('validation_failed', {
        notification_email: ['Enter a valid email address.'],
      }),
      refused('rate_limited'),
    ],
  });
  await changeEmail('coach@ballbandars');

  const field = screen.getByLabelText('Notification email');
  await waitFor(() =>
    expect(field).toHaveAccessibleDescription('Enter a valid email address.'),
  );
  expect(field).toBeInvalid();
  expect(screen.getByRole('dialog')).toBeVisible();

  await userEvent.click(screen.getByRole('button', { name: 'Save email' }));
  expect(await screen.findByText('Not possible now.')).toBeVisible();
});

it('Cancel leaves the notification email as it was', async () => {
  const { sent } = openSettings();
  const user = userEvent.setup();
  await user.click(
    await screen.findByRole('button', { name: 'Change notification email' }),
  );
  await user.clear(screen.getByLabelText('Notification email'));
  await user.click(screen.getByRole('button', { name: 'Cancel' }));
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  expect(screen.getByText('bookings@ballbandars.com')).toBeVisible();
  expect(sent(EMAIL)).toHaveLength(0);
});

it('signs out', async () => {
  const { sent } = openSettings({ '/admin/auth/sign-out': [{ status: 204 }] });
  await userEvent.click(
    within(screen.getByRole('main')).getByRole('button', { name: 'Sign out' }),
  );
  expect(
    await screen.findByRole('heading', { name: 'Welcome back' }),
  ).toBeVisible();
  expect(session.isSignedIn()).toBe(false);
  await waitFor(() => expect(sent('/admin/auth/sign-out')).toHaveLength(1));
});
