import {
  act,
  fireEvent,
  screen,
  waitFor,
  within,
} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import type { Notice } from '@/api/notifications';
import { session } from '@/api/session';
import { noticeTime } from '@/lib/format';
import { renderApp, serveApi } from './helpers';

vi.setConfig({ testTimeout: 20_000 });

const notice = (
  n: number,
  title: string,
  body: string,
  extra: Partial<Notice> = {},
): Notice => ({
  id: `n-${n}`,
  kind: 'new_request',
  title,
  body,
  booking_request: { id: `r-${n}`, request_number: `R-${n}` },
  is_read: false,
  created_at: '2026-10-22T09:00:00Z',
  time_label: '1 h ago',
  ...extra,
});
/** Figma 24: four new, one read. */
const alerts: Notice[] = [
  notice(
    1053,
    'New request R-1053',
    'Chris Morgan · Team Coverage · ECNL Boys Showcase. Conflicts with R-1045.',
  ),
  notice(
    1052,
    'New request R-1052',
    'Lena Kim · Player Highlights · Desert Cup Showcase. Same match as R-1047.',
    { time_label: '2 h ago' },
  ),
  notice(
    1047,
    'Deposit link expires in 5 h',
    "R-1047 · Jordan Brooks hasn't paid the $50 deposit yet.",
    { kind: 'deposit_link_expiring', time_label: '3 h ago' },
  ),
  notice(1050, 'Conflict on R-1050', "Sofia Diaz's match overlaps R-1046.", {
    kind: 'conflict',
    time_label: 'Yesterday',
  }),
  notice(
    1048,
    'Deposit paid · R-1048',
    'Hannah Lee paid the $100 deposit. The booking is confirmed.',
    { kind: 'deposit_paid', is_read: true, time_label: 'Oct 20' },
  ),
];
const page = (results: Notice[], next: string | null = null) => ({
  count: results.length,
  next,
  previous: null,
  results,
});

function serve(extra: Parameters<typeof serveApi>[0] = {}) {
  return serveApi({
    'GET /admin/auth/me': () => ({
      id: '1',
      name: 'Ballbandars',
      email: 'admin@ballbandars.com',
    }),
    'GET /admin/settings': () => ({
      admin_account: {
        name: 'Ballbandars',
        email: 'admin@ballbandars.com',
        notification_email: 'admin@ballbandars.com',
      },
      payments: {
        stripe_status: 'connected',
        payout_bank: 'Mercury',
        stripe_dashboard_url: 'https://dashboard.stripe.com',
      },
    }),
    'GET /admin/notifications/unread-count': () => ({
      unread_count: 4,
      unread_label: '4 new',
    }),
    'GET /admin/notifications': () => page(alerts),
    ...extra,
  });
}

const bell = () => screen.getByRole('button', { name: /^Notifications/ });
/** The first test of a run also waits for the app to load. */
const newBell = () =>
  screen.findByRole(
    'button',
    { name: 'Notifications (new)' },
    { timeout: 4000 },
  );
async function openPanel() {
  await userEvent.click(await newBell());
  const panel = screen.getByRole('dialog', { name: 'Notifications' });
  await within(panel).findByText('New request R-1053');
  return panel;
}

beforeEach(() => {
  localStorage.clear();
  session.save({ access_token: 'a', refresh_token: 'r' });
});
afterEach(() => vi.unstubAllGlobals());

it('opens the panel from the bell, newest first (24)', async () => {
  serve();
  renderApp('/settings');
  const panel = await openPanel();
  expect(bell()).toHaveAttribute('aria-expanded', 'true');
  expect(within(panel).getByText('4 new')).toBeVisible();
  const rows = within(panel).getAllByRole('link');
  expect(rows.map((row) => row.textContent)).toEqual([
    expect.stringMatching(/^New request R-1053Chris Morgan.*1 h agoUnread$/),
    expect.stringMatching(/^New request R-1052.*2 h agoUnread$/),
    expect.stringMatching(/^Deposit link expires in 5 h.*3 h agoUnread$/),
    expect.stringMatching(/^Conflict on R-1050.*YesterdayUnread$/),
    // Read: no dot.
    expect.stringMatching(/^Deposit paid · R-1048.*Oct 20$/),
  ]);
  expect(rows[0]).toHaveAttribute('href', '/booking-requests/r-1053');
  expect(
    within(panel).getByRole('button', { name: 'Mark all as read' }),
  ).toBeEnabled();
});

it('marks an alert read and opens its request', async () => {
  const calls = serve({
    'POST /admin/notifications/n-1053/read': () => ({
      unread_count: 3,
      unread_label: '3 new',
      notification: { ...alerts[0], is_read: true },
    }),
  });
  const router = renderApp('/settings');
  const panel = await openPanel();
  await userEvent.click(
    within(panel).getByRole('link', { name: /New request R-1053/ }),
  );
  expect(router.state.location.pathname).toBe('/booking-requests/r-1053');
  expect(
    screen.queryByRole('dialog', { name: 'Notifications' }),
  ).not.toBeInTheDocument();
  await waitFor(() =>
    expect(calls.map(({ name }) => name)).toContain(
      'POST /admin/notifications/n-1053/read',
    ),
  );
  // Still 3 new.
  expect(bell()).toHaveAccessibleName('Notifications (new)');
});

it('marks everything read (24a)', async () => {
  const calls = serve({
    'POST /admin/notifications/read-all': () => ({
      unread_count: 0,
      unread_label: null,
      marked: 4,
    }),
  });
  renderApp('/settings');
  const panel = await openPanel();
  await userEvent.click(
    within(panel).getByRole('button', { name: 'Mark all as read' }),
  );
  await waitFor(() =>
    expect(
      within(panel).getByRole('button', { name: 'Mark all as read' }),
    ).toBeDisabled(),
  );
  expect(within(panel).queryByText('4 new')).not.toBeInTheDocument();
  expect(within(panel).queryByText('Unread')).not.toBeInTheDocument();
  expect(bell()).toHaveAccessibleName('Notifications');
  expect(calls.map(({ name }) => name)).toContain(
    'POST /admin/notifications/read-all',
  );
});

it('closes with Escape, the bell or a click beside it', async () => {
  serve();
  renderApp('/settings');
  const panel = await openPanel();
  await userEvent.keyboard('{Escape}');
  expect(panel).not.toBeInTheDocument();
  expect(bell()).toHaveFocus();
  expect(bell()).toHaveAttribute('aria-expanded', 'false');

  await userEvent.click(bell());
  expect(screen.getByRole('dialog', { name: 'Notifications' })).toBeVisible();
  await userEvent.click(bell());
  expect(
    screen.queryByRole('dialog', { name: 'Notifications' }),
  ).not.toBeInTheDocument();

  await userEvent.click(bell());
  await userEvent.click(screen.getByRole('heading', { name: 'Settings' }));
  expect(
    screen.queryByRole('dialog', { name: 'Notifications' }),
  ).not.toBeInTheDocument();
});

it('loads older alerts at the end of the list', async () => {
  const first = Array.from({ length: 20 }, (_, i) =>
    notice(2000 - i, `New request R-${2000 - i}`, 'A request.'),
  );
  // The newest one moved down: page 2 starts with the last row of page 1 again.
  const second = [first[19]!, notice(1900, 'New request R-1900', 'Older.')];
  const pages: string[] = [];
  serve({
    'GET /admin/notifications': (_body, query) => {
      pages.push(query.get('page') ?? '');
      return query.get('page') === '2'
        ? page(second)
        : page(first, '/admin/notifications?page=2');
    },
  });
  renderApp('/settings');
  await userEvent.click(await newBell());
  const panel = screen.getByRole('dialog', { name: 'Notifications' });
  const list = (await within(panel).findByRole('list')).parentElement!;
  fireEvent.scroll(list);
  expect(await within(panel).findByText('New request R-1900')).toBeVisible();
  expect(within(panel).getAllByRole('link')).toHaveLength(21);
  expect(pages).toEqual(['1', '2']);
});

it('can try again when the alerts do not load', async () => {
  let isDown = true;
  serve({
    'GET /admin/notifications': () =>
      isDown
        ? Response.json(
            { code: 'internal_error', message: 'Something went wrong.' },
            { status: 500 },
          )
        : page(alerts),
  });
  renderApp('/settings');
  await userEvent.click(await newBell());
  const panel = screen.getByRole('dialog', { name: 'Notifications' });
  expect(await within(panel).findByRole('alert')).toHaveTextContent(
    'Something went wrong.',
  );
  isDown = false;
  await userEvent.click(
    within(panel).getByRole('button', { name: 'Try again' }),
  );
  expect(await within(panel).findByText('New request R-1053')).toBeVisible();
});

/** The browser's EventSource: the test sends the events. */
class FakeStream extends EventTarget {
  static last: FakeStream | undefined;
  isClosed = false;
  constructor(readonly url: string) {
    super();
    FakeStream.last = this;
  }
  close() {
    this.isClosed = true;
  }
  send(type: string, data: unknown) {
    act(() => {
      this.dispatchEvent(
        new MessageEvent(type, { data: JSON.stringify(data) }),
      );
    });
  }
}

it('shows new alerts as they come, and signs out when the API says so', async () => {
  FakeStream.last = undefined;
  vi.stubGlobal('EventSource', FakeStream);
  serve({
    'GET /admin/notifications/unread-count': () => ({
      unread_count: 0,
      unread_label: null,
    }),
    'GET /admin/notifications': () =>
      page(alerts.map((alert) => ({ ...alert, is_read: true }))),
    'POST /admin/notifications/stream-ticket': () => ({
      ticket: 't-1',
      expires_at: '2026-10-22T10:01:00Z',
      stream_url: 'http://localhost:3000/admin/notifications/stream?ticket=t-1',
    }),
    'POST /admin/auth/sign-out': () => ({}),
  });
  const router = renderApp('/settings');
  await waitFor(() => expect(FakeStream.last).toBeDefined());
  const stream = FakeStream.last!;
  expect(stream.url).toBe(
    'http://localhost:3000/admin/notifications/stream?ticket=t-1',
  );
  stream.send('ready', { unread_count: 0, unread_label: null });
  await userEvent.click(bell());
  const panel = screen.getByRole('dialog', { name: 'Notifications' });
  await within(panel).findByText('New request R-1053');

  stream.send('notification', {
    notification: notice(
      1054,
      'New request R-1054',
      'Ruth Adams · Player Highlights · Desert Cup Showcase.',
      { time_label: 'Just now' },
    ),
    unread_count: 1,
    unread_label: '1 new',
  });
  // The cache tells the panel a moment later.
  await waitFor(() =>
    expect(within(panel).getAllByRole('link')[0]).toHaveTextContent(
      /^New request R-1054.*Just nowUnread$/,
    ),
  );
  expect(within(panel).getByText('1 new')).toBeVisible();
  expect(bell()).toHaveAccessibleName('Notifications (new)');

  stream.send('signed_out', {});
  await waitFor(() => expect(router.state.location.pathname).toBe('/sign-in'));
  expect(stream.isClosed).toBe(true);
});

it('writes the age of an alert as the API does', () => {
  const now = new Date('2026-10-22T12:00:00Z');
  const ago = (minutes: number) =>
    noticeTime(new Date(now.getTime() - minutes * 60_000).toISOString(), now);
  expect(ago(0)).toBe('Just now');
  expect(ago(12)).toBe('12 min ago');
  expect(ago(61)).toBe('1 h ago');
  expect(ago(25 * 60)).toBe('Yesterday');
  expect(noticeTime('2026-10-19T12:00:00Z', now)).toBe('Oct 19');
  expect(noticeTime('2025-10-19T12:00:00Z', now)).toBe('Oct 19, 2025');
});
