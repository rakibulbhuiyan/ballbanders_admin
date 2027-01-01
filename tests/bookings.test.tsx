import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { session } from '@/api/session';
import { linkExpiry, money, parseMoney, timeAgo, timeLeft } from '@/lib/format';
import { renderApp } from './helpers';

const pending = {
  id: 'id-1053',
  request_number: 'R-1053',
  status: 'pending_review',
  created_at: new Date(Date.now() - 3_700_000).toISOString(),
  customer_name: 'Chris Morgan',
  customer_email: 'chris.morgan@email.com',
  event_name: 'ECNL Boys Showcase',
  service_label: 'Team Coverage',
  coverage: 'whole_team',
  player_count: null,
  match_count: 1,
  total_cents: 80000,
  deposit_cents: 15000,
  deposit_link: null,
  flags: [{ kind: 'conflict', request_id: 'x', request_number: 'R-1045' }],
  actions: ['view', 'approve', 'mark_unavailable'],
};
const approved = {
  ...pending,
  id: 'id-1049',
  request_number: 'R-1049',
  status: 'approved',
  customer_name: 'Andre Williams',
  coverage: 'players',
  player_count: 1,
  match_count: 2,
  deposit_link: { url: 'http://localhost:3000/v1/pay/abc' },
  flags: [],
  actions: [
    'view',
    'copy_deposit_link',
    'resend_deposit_link',
    'confirm_deposit',
    'mark_unavailable',
  ],
};

type Handler = (request: Request) => unknown;

/** Every endpoint of the two screens; `extra` adds or replaces some, by "METHOD /path". */
function serve(extra: Record<string, Handler> = {}) {
  const list = (results: unknown[], count = results.length) => ({
    count,
    next: null,
    previous: null,
    results,
  });
  const handlers: Record<string, Handler> = {
    'GET /admin/auth/me': () => ({
      id: '1',
      name: 'Rakib',
      email: 'admin@ballbandars.com',
    }),
    'GET /admin/notifications/unread-count': () => ({ unread_count: 2 }),
    'GET /admin/booking-requests': () => list([pending, approved], 23),
    'GET /admin/booking-requests/counts': () => ({
      all: 23,
      pending_review: 4,
      approved: 2,
      confirmed: 9,
      delivered: 6,
      unavailable: 1,
      expired: 1,
      cancelled: 0,
      conflicts: 2,
    }),
    'GET /admin/dashboard/summary': () => ({
      pending_review_count: 4,
      approved_count: 2,
      confirmed_count: 9,
      deposits_due_cents: 15000,
      balances_due_cents: 222000,
      stripe_connected: false,
    }),
    'GET /admin/payments/to-collect': () =>
      list([
        {
          booking_request_id: 'id-1038',
          request_number: 'R-1038',
          customer_name: 'Coach Miller',
          kind: 'balance',
          amount_cents: 130000,
          link: null,
          review_stage_label: 'Review done',
          actions: ['view', 'send_balance_link', 'confirm_balance'],
        },
      ]),
    'GET /admin/matches/upcoming': () =>
      list([
        {
          id: 'm1',
          team_name: 'Sporting KC',
          age_group: 'U15',
          opponent: 'Real Salt Lake',
          field: 'Field 1',
          starts_at: '2026-10-24T22:00:00.000Z',
          day_label: 'Sat, Oct 24',
          time_label: '3:00 PM',
          time_zone: 'America/Phoenix',
          event_name: 'Desert Cup Showcase',
          booking_request_id: 'id-1040',
          request_number: 'R-1040',
          coverage: 'players',
          player_count: 1,
          services: ['player_highlights', 'raw_footage'],
          service_label: 'Highlight + Raw',
          payment_status: 'deposit_paid',
        },
      ]),
    ...extra,
  };
  const calls: string[] = [];
  vi.stubGlobal(
    'fetch',
    vi.fn(async (request: Request) => {
      const url = new URL(request.url);
      calls.push(`${request.method} ${url.pathname}${url.search}`);
      const handler = handlers[`${request.method} ${url.pathname}`];
      if (!handler) throw new Error(`Not mocked: ${calls.at(-1)}`);
      const body = handler(request);
      return body instanceof Response ? body : Response.json(body);
    }),
  );
  return calls;
}

beforeEach(() => {
  localStorage.clear();
  session.save({ access_token: 'a', refresh_token: 'r' });
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

async function openMenu(requestNumber: string) {
  const user = userEvent.setup();
  await user.click(
    await screen.findByRole('button', { name: `Actions for ${requestNumber}` }),
  );
  return { user, menu: screen.getByRole('menu') };
}

it('shows the dashboard from the API (1)', async () => {
  serve();
  renderApp('/');

  expect(await screen.findByText('$2,220')).toBeVisible();
  expect(await screen.findByText('Conflict with R-1045')).toBeVisible();
  expect(screen.getByText('Whole team · 1 match')).toBeVisible();
  expect(
    await screen.findByText('Review done · send balance link'),
  ).toBeVisible();
  expect(await screen.findByText('HL + RAW')).toBeVisible();
  expect(screen.getByText(/Stripe is not connected/)).toBeVisible();
  expect(
    await screen.findByRole('button', { name: 'Notifications (new)' }),
  ).toBeVisible();
});

it('shows the kickoff where the match is, not where the admin is', async () => {
  serve();
  renderApp('/');

  const row = await screen.findByRole('row', { name: /Sporting KC/ });
  expect(within(row).getByText('3:00 PM')).toBeVisible();
  expect(within(row).getByText('Sat, Oct 24')).toBeVisible();
});

it('filters by tab and pages, and keeps both in the address (02)', async () => {
  const calls = serve();
  const router = renderApp('/booking-requests');
  const user = userEvent.setup();

  expect(await screen.findByText('Showing 1–10 of 23 requests')).toBeVisible();
  await user.click(screen.getByRole('button', { name: 'Next page' }));
  expect(router.state.location.search).toBe('?page=2');
  await waitFor(() =>
    expect(calls).toContain('GET /admin/booking-requests?page=2&page_size=10'),
  );

  await user.click(screen.getByRole('button', { name: 'Conflicts (2)' }));
  expect(router.state.location.search).toBe('?tab=conflicts');
  await waitFor(() =>
    expect(calls).toContain(
      'GET /admin/booking-requests?has_conflict=true&page=1&page_size=10',
    ),
  );
});

it('marks a request whose group is over 6 players with other requests', async () => {
  const group = {
    match_number: 1,
    team_name: 'Phoenix Rising',
    player_count: 7,
    request_numbers: ['R-1047'],
    label: 'Match 1: 7 players from Phoenix Rising with R-1047. More than 6: review the booking.',
  };
  serve({
    'GET /admin/booking-requests': () => ({
      count: 2,
      next: null,
      previous: null,
      results: [pending, { ...approved, large_groups: [group] }],
    }),
  });
  renderApp('/booking-requests');

  const row = await screen.findByRole('row', { name: /R-1049/ });
  expect(within(row).getByText('Group over 6')).toBeVisible();
  expect(
    within(screen.getByRole('row', { name: /R-1053/ })).queryByText(
      'Group over 6',
    ),
  ).toBeNull();
});

it('goes back to the last page when the page no longer exists', async () => {
  serve();
  const router = renderApp('/booking-requests?page=9');
  await waitFor(() => expect(router.state.location.search).toBe('?page=3'));
});

it('shows exactly the actions of the API and moves with the arrow keys (03)', async () => {
  serve();
  renderApp('/booking-requests');
  const { user, menu } = await openMenu('R-1053');

  expect(
    within(menu)
      .getAllByRole('menuitem')
      .map((item) => item.textContent),
  ).toEqual([
    'View request',
    'Approve & send deposit link',
    'Mark unavailable',
  ]);
  expect(
    within(menu).getByRole('menuitem', { name: 'View request' }),
  ).toHaveFocus();
  await user.keyboard('{ArrowUp}');
  expect(
    within(menu).getByRole('menuitem', { name: 'Mark unavailable' }),
  ).toHaveFocus();
  await user.keyboard('{Escape}');
  expect(screen.queryByRole('menu')).toBeNull();
  expect(
    screen.getByRole('button', { name: 'Actions for R-1053' }),
  ).toHaveFocus();
});

it('approves, shows the message and reloads the list', async () => {
  const calls = serve({
    'GET /admin/booking-requests': () => ({
      count: 1,
      next: null,
      previous: null,
      results: [{ ...pending, flags: [] }],
    }),
    'POST /admin/booking-requests/id-1053/approve': () => ({
      message: 'R-1053 approved',
      email_sent: true,
    }),
  });
  renderApp('/booking-requests');
  const { user, menu } = await openMenu('R-1053');
  const lists = () =>
    calls.filter((call) => call.startsWith('GET /admin/booking-requests?'));
  expect(lists()).toHaveLength(1);

  await user.click(within(menu).getByText('Approve & send deposit link'));

  expect(await screen.findByText('R-1053 approved')).toBeVisible();
  await waitFor(() => expect(lists()).toHaveLength(2));
});

it('copies the deposit link (04a)', async () => {
  serve();
  renderApp('/booking-requests');
  const { user, menu } = await openMenu('R-1049');
  await user.click(within(menu).getByText('Copy deposit link'));

  expect(await screen.findByText('Deposit link copied')).toBeVisible();
  expect(await navigator.clipboard.readText()).toBe(
    'http://localhost:3000/v1/pay/abc',
  );
});

it('asks before marking unavailable, and shows why it was refused', async () => {
  const path = 'POST /admin/booking-requests/id-1049/mark-unavailable';
  const calls = serve({
    [path]: () =>
      Response.json(
        { code: 'invalid_booking_status', message: 'Already confirmed.' },
        { status: 409 },
      ),
  });
  renderApp('/booking-requests');
  const { user, menu } = await openMenu('R-1049');
  await user.click(within(menu).getByText('Mark unavailable'));

  const dialog = await screen.findByRole('dialog', {
    name: 'Mark R-1049 as unavailable?',
  });
  expect(calls).not.toContain(path);
  // No conflict, so no reason is chosen yet.
  expect(
    within(dialog).getByRole('button', { name: 'Mark unavailable' }),
  ).toBeDisabled();
  await user.click(within(dialog).getByRole('radio', { name: 'Other reason' }));
  await user.click(
    within(dialog).getByRole('button', { name: 'Mark unavailable' }),
  );
  expect(await screen.findByText('Already confirmed.')).toBeVisible();
  expect(screen.queryByRole('dialog')).toBeNull();
});

it('exports the open tab and names the file', async () => {
  URL.createObjectURL = vi.fn(() => 'blob:csv');
  URL.revokeObjectURL = vi.fn();
  const click = vi
    .spyOn(HTMLAnchorElement.prototype, 'click')
    .mockImplementation(() => undefined);
  const calls = serve({
    'GET /admin/booking-requests/export.csv': () =>
      new Response('a,b', {
        headers: {
          'Content-Disposition': 'attachment; filename="bookings-oct-22.csv"',
          'X-Row-Count': '2',
        },
      }),
  });
  renderApp('/booking-requests?tab=approved');
  await userEvent.click(
    await screen.findByRole('button', { name: 'Export CSV' }),
  );

  expect(
    await screen.findByText('bookings-oct-22.csv downloaded · 2 requests'),
  ).toBeVisible();
  expect(calls).toContain(
    'GET /admin/booking-requests/export.csv?status=approved',
  );
  expect(click).toHaveBeenCalledOnce();
});

it('formats money, ages and link expiry', () => {
  const now = new Date(2026, 9, 22, 10);
  const at = (...time: [number, number, number, number?]) =>
    new Date(...time).toISOString();
  expect(money(145000)).toBe('$1,450');
  expect(money(1050)).toBe('$10.50');
  expect(timeAgo(at(2026, 9, 22, 6), now)).toBe('4 h ago');
  expect(timeAgo(at(2026, 9, 21, 9), now)).toBe('Yesterday');
  expect(timeAgo(at(2026, 9, 19, 23), now)).toBe('3 days ago');
  expect(linkExpiry(at(2026, 9, 22, 15), now)).toBe('Link expires in 5h');
  expect(linkExpiry(at(2026, 9, 22, 9), now)).toBe('Link expired');
  expect(timeLeft(at(2026, 9, 22, 15), now)).toBe('5 h left');
  expect(parseMoney('$1,050.50')).toBe(105050);
  expect(parseMoney('100')).toBe(10000);
  expect(parseMoney('1.005')).toBeNull();
  expect(parseMoney('-5')).toBeNull();
});
