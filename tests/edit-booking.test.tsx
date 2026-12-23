import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { session } from '@/api/session';
import { renderApp, serveApi } from './helpers';

const BASE = '/admin/booking-requests/id-1036';

const match = (n: number, more: object = {}) => ({
  id: `m${n}`,
  match_number: n,
  team_name: 'NC Fusion',
  age_group: 'U16',
  opponent: 'Concorde Fire',
  field: 'Field 2',
  starts_at: '2026-10-17T13:00:00.000Z',
  date: '2026-10-17',
  kickoff: '09:00',
  day_label: 'Sat, Oct 17',
  time_label: '9:00 AM',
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
  refundable_cents: 5000,
  ...more,
});
/** R-1036 of Figma 22a: one player, three matches. */
const booking = {
  id: 'id-1036',
  request_number: 'R-1036',
  status: 'confirmed',
  created_at: '2026-10-13T13:12:00.000Z',
  customer_name: 'Emily Carter',
  customer_email: 'emily.c@email.com',
  customer_phone: '(336) 555-0117',
  customer_relationship_label: 'Parent / Guardian',
  event_id: 'ev',
  event_name: 'ECNL Girls North Carolina',
  event_time_zone: 'America/New_York',
  services: ['player_highlights', 'raw_footage'],
  service_label: 'Highlight + Raw',
  coverage: 'players',
  match_count: 3,
  total_cents: 90000,
  deposit_cents: 15000,
  balance_cents: 75000,
  deposit_paid_at: '2026-10-14T18:08:00.000Z',
  balance_paid_at: null,
  deposit_link: null,
  approved_at: null,
  unavailability: null,
  cancellation: null,
  flags: [],
  actions: ['view', 'confirm_balance', 'edit', 'cancel'],
  matches: [
    match(1),
    match(2, { kickoff: '15:30', time_label: '3:30 PM', field: 'Field 6' }),
    match(3, {
      date: '2026-10-18',
      kickoff: '10:00',
      day_label: 'Sun, Oct 18',
      time_label: '10:00 AM',
    }),
  ],
  players: [
    {
      id: 'p1',
      name: 'Ava Carter',
      club_team: 'NC Fusion',
      // Typed by the customer: not one of the suggestions.
      league: 'NPL',
      age_group: 'U16',
      jersey: '7',
      position: 'Midfielder',
    },
  ],
  refundable_cents: 15000,
  pricing: {
    lines: [],
    deposit_breakdown: '3 × $50',
    deposit_paid_cents: 15000,
    balance_paid_cents: null,
    refunded_cents: 0,
  },
  internal_notes: [],
  payment_links: [],
  payments: [],
  refunds: [],
};
const options = {
  events: [],
  services: [
    {
      value: 'highlight_raw',
      form: 'players',
      video_formats: [
        { value: '9:16', label: '9:16 · Vertical' },
        { value: '16:9', label: '16:9 · Widescreen' },
      ],
      content_formats: [],
    },
    {
      value: 'team_coverage',
      form: 'team',
      video_formats: [],
      content_formats: [
        { value: 'highlight_reel', label: 'Highlight reel' },
        { value: 'carousel', label: 'Carousel' },
      ],
    },
  ],
  relationships: [],
  age_groups: ['U15', 'U16'],
  leagues: ['ECNL'],
  positions: ['Midfielder', 'Forward'],
  payment_methods: [],
};
const conflict = {
  title: 'Match 1 now has a scheduling conflict',
  message:
    'The new kickoff (Sat, Oct 17 · 11:00 AM · Field 2) overlaps R-1031 on Field 4 at 11:30 AM.',
  conflicts: [{ match_number: 1, match_id: 'm1', request_number: 'R-1031' }],
};
const refuse = (status: number, code: string, message: string, details = {}) =>
  Response.json({ code, message, details }, { status });
const done = (message: string, detail: object = booking) => ({
  message,
  email_sent: true,
  booking_request: detail,
});

function serve(
  detail: object | (() => object) = booking,
  edit: (body: unknown) => unknown = () => done('R-1036 updated'),
) {
  return serveApi({
    'GET /admin/auth/me': () => ({ id: '1', name: 'Rakib', email: 'a@b.c' }),
    'GET /admin/notifications/unread-count': () => ({ unread_count: 0 }),
    'GET /admin/booking-requests/form-options': () => options,
    'GET /admin/pricing': () => ({}),
    [`GET ${BASE}`]: () => (typeof detail === 'function' ? detail() : detail),
    [`PATCH ${BASE}`]: edit,
  });
}
const sent = (calls: ReturnType<typeof serve>) =>
  calls.filter(({ name }) => name.startsWith('PATCH')).map(({ body }) => body);

const openDrawer = async () => {
  renderApp('/booking-requests/id-1036/edit');
  return within(await screen.findByRole('dialog', { name: 'Edit R-1036' }));
};
const type = (field: HTMLElement, value: string) =>
  fireEvent.change(field, { target: { value } });

beforeEach(() => {
  localStorage.clear();
  session.save({ access_token: 'a', refresh_token: 'r' });
});
afterEach(() => vi.unstubAllGlobals());

it('edits a booking from the ⋯ menu and sends only what changed (22 to 22b)', async () => {
  const moved = {
    ...booking,
    matches: [
      match(1, { kickoff: '11:00', time_label: '11:00 AM' }),
      ...booking.matches.slice(1),
    ],
  };
  let now = booking;
  const calls = serve(
    () => now,
    () => {
      now = moved;
      return done('R-1036 updated · no schedule conflicts', moved);
    },
  );
  const router = renderApp('/booking-requests/id-1036');
  await userEvent.click(
    await screen.findByRole('button', { name: 'Actions for R-1036' }),
  );
  expect(
    screen.getAllByRole('menuitem').map((item) => item.textContent),
  ).toEqual(['Confirm balance payment', 'Edit booking', 'Cancel booking']);
  await userEvent.click(screen.getByRole('menuitem', { name: 'Edit booking' }));

  const drawer = within(screen.getByRole('dialog', { name: 'Edit R-1036' }));
  expect(drawer.getByLabelText('Date *')).toHaveValue('2026-10-17');
  expect(drawer.getByLabelText('Opponent *')).toHaveValue('Concorde Fire');
  await waitFor(() =>
    expect(drawer.getByLabelText('Video format')).toHaveTextContent(
      '9:16 · Vertical',
    ),
  );
  expect(drawer.getByLabelText('League / Competition *')).toHaveTextContent(
    'NPL',
  );
  expect(
    drawer.getByText('Match 2 · Sat, Oct 17 · 3:30 PM · Field 6'),
  ).toBeVisible();
  expect(
    drawer.getByText('Match 3 · Sun, Oct 18 · 10:00 AM · Field 2'),
  ).toBeVisible();
  expect(
    drawer.getByText(/number of matches and price can’t be changed here/),
  ).toBeVisible();

  type(drawer.getByLabelText('Kickoff *'), '11:00');
  type(drawer.getByLabelText('Jersey *'), '10');
  await userEvent.click(drawer.getByRole('button', { name: 'Save changes' }));

  expect(
    await screen.findByText('R-1036 updated · no schedule conflicts'),
  ).toBeVisible();
  await waitFor(() =>
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument(),
  );
  expect(screen.getByText('11:00 AM')).toBeVisible();
  expect(router.state.location.pathname).toBe('/booking-requests/id-1036');
  expect(sent(calls)).toEqual([
    {
      matches: [{ id: 'm1', kickoff: '11:00' }],
      players: [{ id: 'p1', jersey: '10' }],
    },
  ]);
});

it('warns about a conflict, and saves only on purpose (22a1)', async () => {
  const calls = serve(booking, (body) =>
    (body as { confirm_conflicts?: boolean }).confirm_conflicts
      ? done('R-1036 updated · Match 1 overlaps R-1031')
      : refuse(409, 'schedule_conflict', conflict.message, conflict),
  );
  const drawer = await openDrawer();
  const kickoff = drawer.getByLabelText('Kickoff *');
  type(kickoff, '11:00');
  await userEvent.click(drawer.getByRole('button', { name: 'Save changes' }));
  expect(await drawer.findByText(conflict.title)).toBeVisible();
  expect(drawer.getByText(conflict.message)).toBeVisible();
  // Only what the admin moved is red.
  expect(kickoff).toBeInvalid();
  expect(drawer.getByLabelText('Date *')).not.toBeInvalid();

  // Another time is checked again.
  type(kickoff, '11:15');
  expect(drawer.queryByText(conflict.title)).not.toBeInTheDocument();
  await userEvent.click(drawer.getByRole('button', { name: 'Save changes' }));
  await userEvent.click(
    await drawer.findByRole('button', { name: 'Save anyway' }),
  );
  expect(
    await screen.findByText('R-1036 updated · Match 1 overlaps R-1031'),
  ).toBeVisible();
  const change = { matches: [{ id: 'm1', kickoff: '11:15' }] };
  expect(sent(calls)).toEqual([
    { matches: [{ id: 'm1', kickoff: '11:00' }] },
    change,
    { ...change, confirm_conflicts: true },
  ]);
});

it('opens another match, and shows its error beside it', async () => {
  const calls = serve(booking, () =>
    refuse(400, 'validation_failed', 'Some fields are not valid.', {
      fields: { 'matches.0.date': ['Choose a date in the event.'] },
    }),
  );
  const drawer = await openDrawer();
  await userEvent.click(drawer.getByRole('button', { name: 'Edit Match 3' }));
  const dateOf = (name: string) =>
    within(drawer.getByRole('region', { name })).getByLabelText('Date *');
  expect(dateOf('Match 3')).toHaveFocus();
  type(dateOf('Match 3'), '2026-11-30');
  await userEvent.click(drawer.getByRole('button', { name: 'Save changes' }));
  // The only match that was sent, so the API calls it 0.
  await waitFor(() =>
    expect(dateOf('Match 3')).toHaveAccessibleDescription(
      'Choose a date in the event.',
    ),
  );
  expect(dateOf('Match 1')).not.toBeInvalid();
  expect(sent(calls)).toEqual([
    { matches: [{ id: 'm3', date: '2026-11-30' }] },
  ]);
});

it('edits the team of Team Coverage', async () => {
  const calls = serve({
    ...booking,
    coverage: 'whole_team',
    services: ['team_coverage'],
    players: [],
    matches: [
      match(1, {
        video_format: null,
        content_format: 'carousel',
        player_count: null,
        player_ids: [],
        note: 'East side',
      }),
    ],
  });
  const drawer = await openDrawer();
  await waitFor(() =>
    expect(drawer.getByLabelText('Content format')).toHaveTextContent(
      'Carousel',
    ),
  );
  expect(drawer.queryByLabelText('Player name *')).not.toBeInTheDocument();
  type(drawer.getByLabelText('Team / Club name *'), 'NC Courage');
  type(drawer.getByLabelText('Additional note'), '');
  await userEvent.click(drawer.getByRole('button', { name: 'Save changes' }));
  await waitFor(() =>
    expect(sent(calls)).toEqual([
      { matches: [{ id: 'm1', note: '' }], team: { name: 'NC Courage' } },
    ]),
  );
});

it('closes when someone else has closed the request', async () => {
  serve(booking, () =>
    refuse(409, 'invalid_booking_status', 'This booking is cancelled.'),
  );
  const drawer = await openDrawer();
  type(drawer.getByLabelText('Field *'), 'Field 3');
  await userEvent.click(drawer.getByRole('button', { name: 'Save changes' }));
  await waitFor(() =>
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument(),
  );
  // The toast. While the drawer closes, it can show the same words for a moment.
  expect(screen.getByText('This booking is cancelled.')).toBeVisible();
});

it('does not open for a request that cannot be edited', async () => {
  serve({ ...booking, status: 'delivered', actions: ['view'] });
  const router = renderApp('/booking-requests/id-1036/edit');
  expect(await screen.findByRole('heading', { name: 'R-1036' })).toBeVisible();
  await waitFor(() =>
    expect(router.state.location.pathname).toBe('/booking-requests/id-1036'),
  );
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
});
