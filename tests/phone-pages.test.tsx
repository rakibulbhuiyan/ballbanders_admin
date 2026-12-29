import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import type { EventRow } from '@/api/events';
import { session } from '@/api/session';
import { renderApp, serveApi } from './helpers';

/** The phone layouts of Figma's "Responsive 6 to 10" sections. */
beforeEach(() => {
  localStorage.clear();
  session.save({ access_token: 'a', refresh_token: 'r' });
  // A window narrower than 768px.
  vi.stubGlobal('matchMedia', (media: string) => ({
    matches: media.includes('max-width') || media.includes('width <'),
    media,
    addEventListener: () => {},
    removeEventListener: () => {},
  }));
});
afterEach(() => vi.unstubAllGlobals());

const shell = {
  'GET /admin/auth/me': () => ({ id: '1', name: 'Rakib', email: 'a@b.c' }),
  'GET /admin/notifications/unread-count': () => ({ unread_count: 0 }),
};
const page = (results: unknown[], count = results.length, next = false) => ({
  count,
  next: next ? 'http://next' : null,
  previous: null,
  results,
});

const match = (number: number, status: string) => ({
  id: `m${number}`,
  date: '2026-10-24',
  day_label: 'Sat, Oct 24',
  day_match_count: 6,
  starts_at: '2026-10-24T17:00:00.000Z',
  time_label: '1:00 PM',
  time_zone: 'America/New_York',
  field: 'Field 1',
  team_name: `Team ${number}`,
  age_group: 'U15',
  opponent: 'NYCFC',
  note: number === 1 ? 'Film from the north end.' : null,
  event: { id: 'mls', name: 'MLS NEXT Flex' },
  booking_request: {
    id: `id-${number}`,
    request_number: `R-${number}`,
    customer_name: 'Marcus Reed',
    match_count: 1,
    flags: [],
    deposit_link: null,
  },
  service_label: 'Highlight + Raw',
  service_detail: '1 player · #9 Forward',
  status,
  status_label: status,
  overlaps: [],
  actions: ['view'],
});

function serveSchedule() {
  const pages = [
    [
      match(1, 'pending_review'),
      match(2, 'confirmed'),
      match(3, 'pending_review'),
    ],
    [
      match(4, 'pending_review'),
      match(5, 'delivered'),
      match(6, 'paid_in_full'),
    ],
  ];
  const confirmed = [match(2, 'confirmed'), match(5, 'delivered')];
  const isConfirmed = (query: URLSearchParams) =>
    query.get('confirmed_only') === 'true';
  return serveApi({
    ...shell,
    'GET /admin/schedule/overview': () => ({
      view: 'upcoming',
      title: 'Next 7 days',
      range_label: 'Sat, Oct 24 – Fri, Oct 30',
      event: null,
      tabs: [{ event_id: 'mls', name: 'MLS NEXT Flex' }],
      match_count: 6,
    }),
    'GET /admin/schedule/matches': (_body, query) => {
      const number = Number(query.get('page') ?? 1);
      if (isConfirmed(query))
        return page([confirmed[number - 1]!], 2, number < 2);
      return page(pages[number - 1]!, 6, number < 2);
    },
  });
}

it('opens a match for the rest of its facts (18e)', async () => {
  serveSchedule();
  renderApp('/schedule');
  const row = await screen.findByRole(
    'button',
    { name: 'Details of Team 1, 1:00 PM' },
    // The first test also loads the app.
    { timeout: 5000 },
  );
  expect(screen.queryByText('Marcus Reed')).not.toBeInTheDocument();
  await userEvent.click(row);
  expect(row).toHaveAttribute('aria-expanded', 'true');
  expect(screen.getByRole('link', { name: 'R-1' })).toHaveAttribute(
    'href',
    '/booking-requests/id-1',
  );
  expect(screen.getByText('Marcus Reed')).toBeVisible();
  expect(screen.getByText('Film from the north end.')).toBeVisible();
  expect(screen.getByRole('button', { name: 'Actions for R-1' })).toBeVisible();
  await userEvent.click(row);
  expect(screen.queryByText('Marcus Reed')).not.toBeInTheDocument();
});

it('shows only the confirmed matches, and keeps that in the address (18f)', async () => {
  serveSchedule();
  const router = renderApp('/schedule');
  await screen.findByText('Team 1');
  await userEvent.click(screen.getByRole('button', { name: 'Confirmed Only' }));
  expect(router.state.location.search).toBe('?show=confirmed');
  expect(await screen.findByText('Showing 1 confirmed match')).toBeVisible();
  expect(screen.queryByText('Team 1')).not.toBeInTheDocument();

  await userEvent.click(
    screen.getByRole('button', { name: 'Load more matches' }),
  );
  expect(await screen.findByText('Team 5')).toBeVisible();
  expect(screen.queryByText('Team 4')).not.toBeInTheDocument();

  // Another event keeps the filter.
  await userEvent.click(screen.getByRole('button', { name: 'MLS NEXT Flex' }));
  expect(router.state.location.search).toBe('?event=mls&show=confirmed');
});

const event: EventRow = {
  id: 'event-1',
  name: 'MLS NEXT Flex',
  league: { id: 'mls_next', name: 'MLS NEXT' },
  starts_on: '2026-10-24',
  ends_on: '2026-10-26',
  dates_label: 'Oct 24–26, 2026',
  location: 'Boyds, MD',
  time_zone: 'America/New_York',
  image: null,
  booking_status: 'accepting',
  booking_status_label: 'Accepting',
  has_ended: false,
  request_count: 6,
  actions: ['edit', 'view_coverage_schedule', 'close_bookings'],
  unavailable_days: [],
  created_at: '2026-10-01T10:00:00.000Z',
  updated_at: '2026-10-01T10:00:00.000Z',
};

async function editEvent(row: EventRow) {
  const calls = serveApi({
    ...shell,
    'GET /admin/events': () => page([row]),
    'GET /admin/leagues': () => page([row.league]),
    'PATCH /admin/events/event-1': () => ({ message: 'Saved', event: row }),
  });
  renderApp('/events');
  expect(await screen.findByText('MLS NEXT · Oct 24–26, 2026')).toBeVisible();
  expect(screen.getByText('Boyds, MD · 6 requests')).toBeVisible();
  await userEvent.click(
    screen.getByRole('button', { name: 'Actions for MLS NEXT Flex' }),
  );
  await userEvent.click(screen.getByRole('menuitem', { name: 'Edit event' }));
  await screen.findByRole('dialog', { name: 'Edit event' });
  return calls;
}

it('turns a day of the event off (19c)', async () => {
  const calls = await editEvent(event);
  await userEvent.click(
    screen.getByRole('switch', { name: 'Cover Sun, Oct 25' }),
  );
  expect(
    screen.getByText('Unavailable · not shown to customers'),
  ).toBeVisible();
  await userEvent.click(screen.getByRole('button', { name: 'Save changes' }));
  await waitFor(() =>
    expect(calls.find(({ name }) => name.startsWith('PATCH'))?.body).toEqual({
      unavailable_days: ['2026-10-25'],
    }),
  );
});

it('has a switch for every day of an event longer than a month', async () => {
  await editEvent({
    ...event,
    starts_on: '2026-12-25',
    ends_on: '2027-02-28',
  });
  expect(screen.getAllByRole('switch')).toHaveLength(66);
  expect(
    screen.getByRole('switch', { name: 'Cover Sun, Feb 28' }),
  ).toBeChecked();
});

it('leaves out a day off that is no longer in the event', async () => {
  const calls = await editEvent({ ...event, unavailable_days: ['2026-10-26'] });
  await userEvent.click(
    screen.getByRole('switch', { name: 'Cover Sat, Oct 24' }),
  );
  fireEvent.change(screen.getByLabelText('End date *'), {
    target: { value: '2026-10-25' },
  });
  expect(screen.getAllByRole('switch')).toHaveLength(2);
  await userEvent.click(screen.getByRole('button', { name: 'Save changes' }));
  await waitFor(() =>
    expect(calls.find(({ name }) => name.startsWith('PATCH'))?.body).toEqual({
      ends_on: '2026-10-25',
      unavailable_days: ['2026-10-24'],
    }),
  );
});

function openSettings() {
  const calls = serveApi({
    ...shell,
    'GET /admin/settings': () => ({
      admin_account: {
        name: 'Ballbandars',
        email: 'admin@ballbandars.com',
        notification_email: 'old@ballbandars.com',
      },
      payments: {
        stripe_status: 'connected',
        payout_bank: 'Mercury',
        stripe_dashboard_url: 'https://dashboard.stripe.com',
      },
    }),
    'PUT /admin/settings/notification-email': (body) => ({
      message: 'Notification email updated',
      ...(body as object),
    }),
  });
  renderApp('/settings');
  return calls;
}

it('saves the notification email with the button, not on leaving the field (23a1)', async () => {
  const calls = openSettings();
  const field = await screen.findByRole('textbox', {
    name: 'Booking notification email',
  });
  const saved = () => calls.filter(({ name }) => !name.startsWith('GET'));
  fireEvent.change(field, { target: { value: 'new@ballbandars.com' } });
  fireEvent.blur(field);
  const bar = within(screen.getByRole('region', { name: 'Unsaved changes' }));
  expect(bar.getByText('1 unsaved change')).toBeVisible();
  expect(saved()).toEqual([]);

  await userEvent.click(bar.getByRole('button', { name: 'Cancel' }));
  expect(field).toHaveValue('old@ballbandars.com');
  expect(
    screen.queryByRole('region', { name: 'Unsaved changes' }),
  ).not.toBeInTheDocument();

  fireEvent.change(field, { target: { value: 'new@ballbandars.com' } });
  await userEvent.click(screen.getByRole('button', { name: 'Save changes' }));
  await waitFor(() =>
    expect(saved().map(({ body }) => body)).toEqual([
      { notification_email: 'new@ballbandars.com' },
    ]),
  );
});

it('has a Clear search link in place of the menu on the results of a search (25c)', async () => {
  serveApi({
    ...shell,
    'GET /admin/booking-requests': () => page([], 8),
    'GET /admin/booking-requests/counts': () => ({ all: 8 }),
  });
  const router = renderApp('/booking-requests?search=ECNL&tab=confirmed');
  const clear = await screen.findByRole('button', { name: 'Clear search' });
  expect(
    screen.queryByRole('button', { name: 'Actions for the requests' }),
  ).not.toBeInTheDocument();
  // All 8 are on one page.
  expect(screen.queryByText(/Showing 1/)).not.toBeInTheDocument();

  await userEvent.click(clear);
  expect(router.state.location.search).toBe('?tab=confirmed');
  expect(
    await screen.findByRole('button', { name: 'Actions for the requests' }),
  ).toBeVisible();
  // Under the title, and in the menu.
  expect(screen.getAllByText('ID, name, player or club')).toHaveLength(2);
});

it('folds the other matches of Edit booking to cards (22a)', async () => {
  const booked = (n: number, more: object = {}) => ({
    id: `m${n}`,
    match_number: n,
    team_name: 'NC Fusion',
    age_group: 'U16',
    opponent: `Opponent ${n}`,
    field: `Field ${n}`,
    date: '2026-10-17',
    kickoff: '15:30',
    starts_at: '2026-10-17T19:30:00.000Z',
    day_label: 'Sat, Oct 17',
    time_label: '3:30 PM',
    video_format: '9:16',
    content_format: null,
    format_label: '9:16',
    add_on: null,
    player_count: 1,
    player_ids: ['p1'],
    rate_cents: 30000,
    add_on_cents: 0,
    note: null,
    unavailable: null,
    cancelled: null,
    can_cancel: true,
    refundable_cents: 0,
    ...more,
  });
  serveApi({
    ...shell,
    'GET /admin/booking-requests/id-1': () => ({
      id: 'id-1',
      request_number: 'R-1',
      status: 'confirmed',
      created_at: '2026-10-13T13:12:00.000Z',
      customer_name: 'Emily Carter',
      event_id: 'ev',
      event_name: 'ECNL Girls',
      event_time_zone: 'America/New_York',
      services: ['player_highlights'],
      service_label: 'Player Highlights',
      coverage: 'players',
      match_count: 2,
      total_cents: 60000,
      deposit_cents: 10000,
      balance_cents: 50000,
      deposit_paid_at: '2026-10-14T18:08:00.000Z',
      balance_paid_at: null,
      deposit_link: null,
      cancellation: null,
      unavailability: null,
      flags: [],
      actions: ['view', 'edit'],
      matches: [booked(1), booked(2)],
      players: [
        {
          id: 'p1',
          name: 'Ava Carter',
          club_team: 'NC Fusion',
          league: 'ECNL',
          age_group: 'U16',
          jersey: '7',
          position: 'Midfielder',
        },
      ],
      refundable_cents: 10000,
      pricing: {
        lines: [],
        deposit_breakdown: '2 × $50',
        deposit_paid_cents: 10000,
        balance_paid_cents: null,
        refunded_cents: 0,
      },
      internal_notes: [],
      payment_links: [],
      payments: [],
      refunds: [],
    }),
    'GET /admin/booking-requests/form-options': () => ({
      events: [],
      services: [],
      relationships: [],
      age_groups: [],
      leagues: [],
      positions: [],
      payment_methods: [],
    }),
  });
  renderApp('/booking-requests/id-1/edit');
  const drawer = await screen.findByRole('dialog');
  const card = within(drawer).getByRole('region', { name: 'Match 2' });
  expect(within(card).getByText('Sat, Oct 17, 2026')).toBeVisible();
  expect(within(card).getByText('Ava Carter')).toBeVisible();
  expect(within(card).getByText('1 × $300 = $300')).toBeVisible();
  // The API cannot remove a match here.
  expect(
    within(card).queryByRole('button', { name: /Remove/ }),
  ).not.toBeInTheDocument();

  await userEvent.click(
    within(card).getByRole('button', { name: 'Edit Match 2' }),
  );
  expect(within(drawer).getByDisplayValue('Field 2')).toBeVisible();
});
