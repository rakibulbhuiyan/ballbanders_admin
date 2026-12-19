import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { session } from '@/api/session';
import { mockApi, renderApp } from './helpers';

beforeEach(() => {
  session.save({ access_token: 'access-1', refresh_token: 'refresh-1' });
  mockApi({
    '/admin/auth/me': [
      {
        status: 200,
        body: { name: 'Ballbandars', email: 'admin@ballbandars.com' },
      },
    ],
    '/admin/notifications/unread-count': [
      { status: 200, body: { unread_count: 0 } },
    ],
  });
});
afterEach(() => {
  vi.unstubAllGlobals();
  localStorage.clear();
});

const openMenu = async () => {
  await userEvent.click(screen.getByRole('button', { name: 'Open menu' }));
  return screen.getByRole('dialog', { name: 'Menu' });
};

it('opens the sidebar as a menu, and a link in it closes it', async () => {
  const router = renderApp('/payments');
  const menu = await openMenu();
  await userEvent.click(
    within(menu).getByRole('link', { name: 'Pricing & rules' }),
  );
  expect(router.state.location.pathname).toBe('/pricing');
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
});

it('closes with its button', async () => {
  renderApp('/payments');
  const menu = await openMenu();
  await userEvent.click(
    within(menu).getByRole('button', { name: 'Close menu' }),
  );
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
});
