import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import type { NewBooking, QuoteBody } from '@/api/booking-form';
import { session } from '@/api/session';
import { renderApp, serveApi } from './helpers';

const LIST = '/admin/booking-requests';
const options = {
  events: [
    {
      id: 'ev-1',
      name: 'ECNL Girls NC',
      starts_on: '2026-10-24',
      ends_on: '2026-10-25',
      time_zone: 'America/New_York',
      booking_status: 'accepting',
    },
  ],
  services: [
    {
      value: 'player_highlights',
      label: 'Player Highlights',
      price_cents: 22000,
      form: 'players',
      add_on: {
        value: 'instagram_carousel',
        label: 'Instagram Carousel',
        price_cents: 13000,
        option_label: 'Instagram Carousel',
      },
      video_formats: [
        { value: '9:16', label: '9:16 · Vertical' },
        { value: '4:5', label: '4:5 · Feed' },
      ],
      content_formats: [],
    },
    {
      value: 'raw_footage',
      label: 'Raw footage',
      price_cents: 15000,
      form: 'players',
      add_on: null,
      video_formats: [{ value: '9:16', label: '9:16 · Vertical' }],
      content_formats: [],
    },
    {
      value: 'team_coverage',
      label: 'Team Coverage',
      price_cents: 65000,
      form: 'team',
      add_on: {
        value: 'instagram_publication',
        label: 'Ballbandars Instagram Publication',
        price_cents: 15000,
        option_label: 'Yes · +$150',
      },
      video_formats: [],
      content_formats: [
        { value: 'highlight_reel', label: 'Highlight reel' },
        { value: 'carousel', label: 'Carousel' },
      ],
    },
  ],
  relationships: [
    { value: 'parent_guardian', label: 'Parent / Guardian' },
    { value: 'coach', label: 'Coach' },
  ],
  age_groups: ['U14', 'U15'],
  leagues: ['MLS NEXT', 'ECNL'],
  positions: ['Defender', 'Midfielder'],
  payment_methods: [
    { value: 'bank_transfer', label: 'Bank transfer' },
    { value: 'cash', label: 'Cash' },
  ],
};

const conflict = {
  title: 'Match 1 has a scheduling conflict',
  message: 'Match 1 (Sat, Oct 24 · 10:15 AM · Field 14) overlaps R-1031.',
  conflicts: [{ match_number: 1, match_id: null, request_number: 'R-1031' }],
};

/** A simple price: $220 for each player in each match, $50 deposit. */
function quoteOf(body: unknown, more: object = {}) {
  const { matches, players = [] } = body as QuoteBody;
  const units = matches.map(
    (match) => match.player_numbers?.length ?? Math.max(1, players.length),
  );
  const total = units.reduce((sum, n) => sum + n, 0);
  return {
    lines: units.map((n, index) => ({
      match_number: index + 1,
      kind: 'match',
      label: `Match ${index + 1} · ${n} × $220`,
      amount_cents: n * 22000,
    })),
    show_total: units.length > 1,
    total_cents: total * 22000,
    deposit_cents: total * 5000,
    deposit_breakdown: `${total} × $50`,
    balance_cents: total * 17000,
    matches: units.map((n, index) => ({
      match_number: index + 1,
      price_label: `${n} × $220 = $${n * 220}`,
    })),
    conflict: null,
    ...more,
  };
}

const error = (status: number, code: string, message: string, details = {}) =>
  Response.json({ code, message, details }, { status });

function serve(extra: Record<string, (body: unknown) => unknown> = {}) {
  const empty = { count: 0, next: null, previous: null, results: [] };
  return serveApi({
    'GET /admin/auth/me': () => ({ id: '1', name: 'Rakib', email: 'a@b.c' }),
    'GET /admin/notifications/unread-count': () => ({ unread_count: 0 }),
    [`GET ${LIST}`]: () => empty,
    [`GET ${LIST}/counts`]: () => ({ all: 23, approved: 9 }),
    [`GET ${LIST}/form-options`]: () => options,
    [`POST ${LIST}/quote`]: (body) => quoteOf(body),
    [`POST ${LIST}`]: () =>
      Response.json(
        { message: 'R-1056 created', email_sent: true },
        { status: 201 },
      ),
    ...extra,
  });
}
type Calls = ReturnType<typeof serve>;
const created = (calls: Calls) =>
  calls
    .filter(({ name }) => name === `POST ${LIST}`)
    .map(({ body }) => body as NewBooking);

const open = async (path = '/booking-requests/new') => {
  const router = renderApp(path);
  await screen.findByRole('dialog');
  return router;
};
const drawer = () => within(screen.getByRole('dialog'));
const section = (name: string) =>
  within(drawer().getByRole('region', { name }));
const press = (name: string) =>
  userEvent.click(drawer().getByRole('button', { name }));

type Scope = ReturnType<typeof section>;
const type = (scope: Scope, label: string, value: string) =>
  fireEvent.change(scope.getByLabelText(label), { target: { value } });
async function choose(scope: Scope, label: string | RegExp, option: string) {
  fireEvent.click(scope.getByLabelText(label));
  fireEvent.click(await scope.findByRole('option', { name: option }));
}

async function fillCustomer(relationship = 'Parent / Guardian') {
  const customer = section('Customer');
  type(customer, 'Name *', 'Sarah Collins');
  type(customer, 'Email *', 'sarah.c@email.com');
  type(customer, 'Phone *', '(919) 555-0142');
  await choose(customer, /^Relationship/, relationship);
}
async function fillBooking(service = 'Player Highlights') {
  await choose(section('Booking'), 'Event *', 'ECNL Girls NC');
  await choose(section('Booking'), 'Service *', service);
}
async function fillPlayer(scope: Scope, name: string) {
  type(scope, 'Player name *', name);
  type(scope, 'Club / team *', 'NC Courage');
  await choose(scope, 'League / Competition *', 'ECNL');
  await choose(scope, 'Position *', 'Midfielder');
  await choose(scope, 'Age group *', 'U15');
  type(scope, 'Jersey *', '9');
}
function fillMatch(scope: Scope, date = '2026-10-24', kickoff = '10:15') {
  type(scope, 'Date *', date);
  type(scope, 'Kickoff *', kickoff);
  type(scope, 'Field *', 'Field 14');
  type(scope, 'Opponent *', 'Sting Black');
}
async function fillAll() {
  await fillCustomer();
  await fillBooking();
  await fillPlayer(section('Booking'), 'Ella Collins');
  fillMatch(section('Match 1'));
}
/** The price on the screen is the one of what is typed. */
const priceIsCurrent = () =>
  waitFor(() =>
    expect(
      section('Price')
        .getByText(/^Deposit/)
        .closest('dl'),
    ).not.toHaveAttribute('aria-busy'),
  );

// These fill in a whole form, so they need longer than 5 seconds on a busy computer.
vi.setConfig({ testTimeout: 20_000 });

beforeEach(() => {
  localStorage.clear();
  session.save({ access_token: 'a', refresh_token: 'r' });
});
afterEach(() => vi.unstubAllGlobals());

it('opens over the list and goes back to the same tab (22e)', async () => {
  serve();
  const router = renderApp('/booking-requests?tab=approved');
  await userEvent.click(
    await screen.findByRole('link', { name: '+ New booking' }),
  );
  expect(screen.getByRole('dialog', { name: 'New booking' })).toBeVisible();
  // The breadcrumb is the one of the list.
  expect(
    screen.getByRole('navigation', { name: 'Breadcrumb' }),
  ).toHaveTextContent(/Booking requests$/);
  expect(section('Price').getByText(/Choose a service/)).toBeVisible();

  await press('Cancel');
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  expect(router.state.location).toMatchObject({
    pathname: '/booking-requests',
    search: '?tab=approved',
  });
});

it('creates a booking for one player (22e, 22f)', async () => {
  const message = 'R-1056 created · $50 deposit link sent to sarah.c@email.com';
  const calls = serve({
    [`POST ${LIST}`]: () =>
      Response.json({ message, email_sent: true }, { status: 201 }),
  });
  const router = await open('/booking-requests/new?tab=approved');
  await fillAll();

  expect(
    await section('Price').findByText('Deposit due (1 × $50)'),
  ).toBeVisible();
  // One line only: the design has no Total.
  expect(section('Price').queryByText('Total')).not.toBeInTheDocument();
  expect(
    section('Payment').getByLabelText('Email a $50 deposit link'),
  ).toBeChecked();
  // With one player there is nothing to choose.
  expect(screen.queryByText('Players in this match *')).not.toBeInTheDocument();

  await press('Create booking');
  expect(await screen.findByText(message)).toBeVisible();
  await waitFor(() =>
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument(),
  );
  // All requests, where the new one is at the top.
  expect(router.state.location).toMatchObject({
    pathname: '/booking-requests',
    search: '',
  });
  expect(created(calls)).toEqual([
    {
      customer: {
        name: 'Sarah Collins',
        email: 'sarah.c@email.com',
        phone: '(919) 555-0142',
        relationship: 'parent_guardian',
      },
      event_id: 'ev-1',
      service: 'player_highlights',
      players: [
        {
          name: 'Ella Collins',
          club_team: 'NC Courage',
          league: 'ECNL',
          position: 'Midfielder',
          age_group: 'U15',
          jersey: '9',
        },
      ],
      matches: [
        {
          date: '2026-10-24',
          kickoff: '10:15',
          field: 'Field 14',
          opponent: 'Sting Black',
          video_format: '9:16',
        },
      ],
      payment: { type: 'deposit_link' },
      expected_total_cents: 22000,
      idempotency_key: expect.stringMatching(/^[0-9a-f-]{36}$/),
    },
  ]);
});

it('opens no empty Video format list before a service is chosen', async () => {
  serve();
  await open();
  const field = drawer().getByRole('combobox', { name: /^Video format/ });
  expect(field).toHaveTextContent('Choose a service first');
  await userEvent.click(field);
  expect(field).toHaveAttribute('aria-expanded', 'false');
  expect(drawer().queryByRole('listbox')).not.toBeInTheDocument();
});

it('folds what is filled in when a player or match is added (22e1, 22f2)', async () => {
  const calls = serve();
  await open();
  await fillAll();

  await press('Add another player');
  expect(section('Customer').getByText('Parent / Guardian')).toBeVisible();
  expect(section('Player 1').getByText('Ella Collins')).toBeVisible();
  expect(section('Player 2').getByLabelText('Player name *')).toHaveFocus();
  await fillPlayer(section('Player 2'), 'Mia Collins');

  await press('Add another match');
  const first = section('Match 1');
  expect(first.getByText('Sat, Oct 24, 2026')).toBeVisible();
  expect(first.getByText('10:15 AM')).toBeVisible();
  // A player who is added later is in the matches that are already there.
  expect(first.getByText('Ella Collins, Mia Collins')).toBeVisible();
  expect(await first.findByText('2 × $220 = $440')).toBeVisible();

  const second = section('Match 2');
  expect(second.getByLabelText('Date *')).toHaveFocus();
  fillMatch(second, '2026-10-25', '09:00');
  await userEvent.click(second.getByLabelText('Mia Collins'));
  await choose(second, 'Add-ons', 'Instagram Carousel');
  await choose(second, 'Video format', '4:5 · Feed');
  expect(
    await section('Payment').findByLabelText('Email a $150 deposit link'),
  ).toBeVisible();
  expect(section('Price').getByText('Total')).toBeVisible();

  await press('Create booking');
  await waitFor(() => expect(created(calls)).toHaveLength(1));
  const [body] = created(calls);
  expect(body!.players).toHaveLength(2);
  expect(body!.matches).toMatchObject([
    { player_numbers: [1, 2], video_format: '9:16' },
    { player_numbers: [1], video_format: '4:5', add_on: 'instagram_carousel' },
  ]);
  expect(body!.matches[0]).not.toHaveProperty('add_on');
  expect(body!.expected_total_cents).toBe(66000);
});

it('opens a card again, and removes a match', async () => {
  serve();
  await open();
  await fillAll();
  await press('Add another match');
  // The only player cannot be removed.
  expect(
    screen.queryByRole('button', { name: 'Remove Player 1' }),
  ).not.toBeInTheDocument();
  await press('Edit Match 1');
  expect(section('Match 1').getByLabelText('Date *')).toHaveValue('2026-10-24');
  expect(section('Match 1').getByLabelText('Date *')).toHaveFocus();

  await press('Remove Match 2');
  expect(
    screen.queryByRole('region', { name: 'Match 2' }),
  ).not.toBeInTheDocument();
  expect(
    screen.queryByRole('button', { name: 'Remove Match 1' }),
  ).not.toBeInTheDocument();
});

it('asks for the team with Team Coverage (22e2)', async () => {
  const calls = serve();
  await open();
  await fillBooking('Team Coverage');
  await fillCustomer('Coach');
  expect(
    section('Customer').getByLabelText('Relationship to team *'),
  ).toHaveTextContent('Coach');
  expect(screen.queryByLabelText('Player name *')).not.toBeInTheDocument();
  expect(
    screen.queryByRole('button', { name: 'Add another player' }),
  ).not.toBeInTheDocument();
  type(section('Booking'), 'Team / Club name *', 'NC Courage');
  await choose(section('Booking'), 'Age group *', 'U15');
  const match = section('Match 1');
  fillMatch(match);
  await choose(match, 'Content format *', 'Highlight reel');
  await choose(match, 'Ballbandars Instagram Publication', 'Yes · +$150');

  await press('Create booking');
  await waitFor(() => expect(created(calls)).toHaveLength(1));
  const [body] = created(calls);
  expect(body!.team).toEqual({ name: 'NC Courage', age_group: 'U15' });
  expect(body).not.toHaveProperty('players');
  expect(body!.matches).toEqual([
    {
      date: '2026-10-24',
      kickoff: '10:15',
      field: 'Field 14',
      opponent: 'Sting Black',
      content_format: 'highlight_reel',
      add_on: 'instagram_publication',
    },
  ]);
});

it('never takes an add-on along to another service', async () => {
  const calls = serve();
  await open();
  await fillBooking();
  await choose(section('Match 1'), 'Add-ons', 'Instagram Carousel');
  await choose(section('Booking'), 'Service *', 'Raw footage');
  expect(
    section('Match 1').queryByLabelText('Add-ons'),
  ).not.toBeInTheDocument();
  await choose(section('Booking'), 'Service *', 'Team Coverage');
  expect(
    section('Match 1').getByLabelText('Ballbandars Instagram Publication'),
  ).toHaveTextContent('No');
  await waitFor(() =>
    expect(calls.at(-1)!.body).toMatchObject({ service: 'team_coverage' }),
  );
  expect((calls.at(-1)!.body as QuoteBody).matches).toEqual([{}]);
});

it('records a payment received outside Stripe (22e3, 22f1)', async () => {
  const calls = serve();
  await open();
  await fillAll();
  const payment = section('Payment');
  await userEvent.click(
    payment.getByLabelText('Record payment received outside Stripe'),
  );
  expect(
    await section('Price').findByText('Deposit paid (1 × $50)'),
  ).toBeVisible();
  // The whole deposit, until the admin types something else.
  expect(payment.getByLabelText('Amount received *')).toHaveValue('$50');
  type(payment, 'Date received *', '2026-10-22');
  await choose(payment, 'Method *', 'Cash');

  await press('Create & record payment');
  await waitFor(() => expect(created(calls)).toHaveLength(1));
  expect(created(calls)[0]!.payment).toEqual({
    type: 'outside_stripe',
    amount_cents: 5000,
    paid_on: '2026-10-22',
    method: 'cash',
  });
});

it('opens the card with a wrong field and goes to it', async () => {
  const calls = serve({
    [`POST ${LIST}`]: () =>
      error(400, 'validation_failed', 'Some fields are not valid.', {
        fields: {
          'matches.0.kickoff': ['This kickoff has passed.'],
          'matches.1.date': ['Enter the date.'],
        },
      }),
  });
  await open();
  await fillAll();
  await press('Add another match');
  await press('Create booking');
  await waitFor(() => expect(created(calls)).toHaveLength(1));
  const kickoff = await section('Match 1').findByLabelText('Kickoff *');
  expect(kickoff).toHaveAccessibleDescription('This kickoff has passed.');
  expect(kickoff).toHaveFocus();
  expect(
    section('Match 2').getByLabelText('Date *'),
  ).toHaveAccessibleDescription('Enter the date.');

  // The message stays with its match when the one before it goes.
  await press('Remove Match 1');
  expect(
    section('Match 1').getByLabelText('Date *'),
  ).toHaveAccessibleDescription('Enter the date.');
  expect(
    screen.queryByText('This kickoff has passed.'),
  ).not.toBeInTheDocument();
});

it('checks a conflict again after a change', async () => {
  const calls = serve({
    [`POST ${LIST}/quote`]: (body) =>
      quoteOf(body, {
        conflict:
          (body as QuoteBody).matches[0]!.kickoff === '10:15' ? conflict : null,
      }),
  });
  await open();
  await fillAll();
  expect(await screen.findByText(conflict.title)).toBeVisible();

  // The red box is still about the old time.
  type(section('Match 1'), 'Kickoff *', '15:00');
  fireEvent.click(drawer().getByRole('button', { name: 'Create anyway' }));
  await waitFor(() => expect(created(calls)).toHaveLength(1));
  expect(created(calls)[0]).not.toHaveProperty('confirm_conflicts');
});

it('creates a booking with a conflict only on purpose', async () => {
  const calls = serve({
    [`POST ${LIST}/quote`]: (body) => quoteOf(body, { conflict }),
  });
  await open();
  await fillAll();
  await screen.findByText(conflict.title);
  await priceIsCurrent();
  await press('Create anyway');
  await waitFor(() => expect(created(calls)).toHaveLength(1));
  expect(created(calls)[0]!.confirm_conflicts).toBe(true);
});

it('says when the price has changed, and sends the same key again', async () => {
  let tries = 0;
  const message =
    'The price has changed. The total is now $240. Check it and create the booking again.';
  const calls = serve({
    [`POST ${LIST}`]: () =>
      ++tries === 1
        ? error(409, 'price_changed', message)
        : Response.json(
            { message: 'R-1056 created', email_sent: true },
            { status: 201 },
          ),
    [`POST ${LIST}/quote`]: (body) =>
      quoteOf(
        body,
        tries > 0 ? { total_cents: 24000, deposit_breakdown: 'new' } : {},
      ),
  });
  await open();
  await fillAll();
  await section('Price').findByText('Deposit due (1 × $50)');
  await priceIsCurrent();
  await press('Create booking');
  expect(await screen.findByText(message)).toBeVisible();
  expect(await section('Price').findByText('Deposit due (new)')).toBeVisible();

  await press('Create booking');
  expect(await screen.findByText('R-1056 created')).toBeVisible();
  const bodies = created(calls);
  expect(bodies.map((body) => body.expected_total_cents)).toEqual([
    22000, 24000,
  ]);
  expect(bodies[0]!.idempotency_key).toBe(bodies[1]!.idempotency_key);
});
