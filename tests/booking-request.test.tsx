import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { session } from '@/api/session';
import { renderApp } from './helpers';

const match = (n: number, more: object = {}) => ({
  id: `m${n}`,
  match_number: n,
  team_name: 'Texas Rush',
  age_group: 'U17',
  opponent: 'Solar SC',
  field: 'Field 5',
  starts_at: '2026-10-31T18:00:00.000Z',
  day_label: 'Sat, Oct 31',
  time_label: '2:00 PM',
  format_label: 'Carousel',
  add_on: null,
  player_count: null,
  player_ids: [],
  rate_cents: 65000,
  add_on_cents: 0,
  note: null,
  unavailable: null,
  cancelled: null,
  can_cancel: false,
  refundable_cents: 0,
  ...more,
});
/** R-1050 of Figma 05: two matches, the first one clashes. */
const request = {
  id: 'id-1050',
  request_number: 'R-1050',
  status: 'pending_review',
  created_at: '2026-10-21T22:40:00.000Z',
  customer_name: 'Sofia Diaz',
  customer_email: 'sofia.diaz@email.com',
  customer_phone: '(214) 555-0192',
  customer_relationship_label: 'Team manager',
  event_id: 'ev',
  event_name: 'ECNL Boys Showcase',
  event_time_zone: 'America/New_York',
  services: ['team_coverage', 'instagram_publication'],
  service_label: 'Team Coverage + Ballbandars Instagram Publication',
  coverage: 'whole_team',
  match_count: 2,
  total_cents: 145000,
  deposit_cents: 30000,
  balance_cents: 115000,
  deposit_paid_at: null,
  balance_paid_at: null,
  deposit_link: null,
  approved_at: null,
  unavailability: null,
  cancellation: null,
  refundable_cents: 0,
  flags: [{ kind: 'conflict', request_id: 'x', request_number: 'R-1046' }],
  large_groups: [] as object[],
  actions: ['view', 'approve', 'mark_unavailable', 'edit', 'cancel'],
  matches: [
    match(1, { add_on: 'instagram_publication', add_on_cents: 15000 }),
    match(2, { day_label: 'Sun, Nov 1', time_label: '10:00 AM' }),
  ],
  players: [],
  pricing: {
    lines: [
      {
        match_number: 1,
        kind: 'match',
        label: 'Match 1 · Team Coverage',
        amount_cents: 65000,
      },
    ],
    deposit_breakdown: '2 matches × $150',
    deposit_paid_cents: null,
    balance_paid_cents: null,
    refunded_cents: 0,
  },
  internal_notes: [] as object[],
  payment_links: [] as object[],
  payments: [] as object[],
  refunds: [] as object[],
};

const overlap = (kind: string, number: string, id: string) => ({
  kind,
  label: `${kind === 'conflict' ? 'Conflict with' : 'Same match as'} ${number}`,
  booking_request_id: `id-${number}`,
  request_number: number,
  match_id: id,
  starts_at: '2026-10-31T18:30:00.000Z',
  time_label: '2:30 PM',
  field: 'Field 3',
});
const scheduled = (id: string, owner: string, name: string, overlaps = {}) => ({
  id,
  booking_request: { id: owner, request_number: '', customer_name: name },
  status_label: 'Confirmed',
  overlaps: Array.isArray(overlaps) ? overlaps : [],
});

type Call = { name: string; body: unknown };

function serve(
  detail: object = request,
  schedule: unknown[] = [
    scheduled('m1', 'id-1050', 'Sofia Diaz', [
      overlap('conflict', 'R-1046', 'o1'),
    ]),
    scheduled('m2', 'id-1050', 'Sofia Diaz'),
    scheduled('o1', 'id-R-1046', 'Coach Davis'),
  ],
  extra: Record<string, (body: unknown) => unknown> = {},
) {
  const done = (message: string) => () => ({
    message,
    email_sent: true,
    booking_request: detail,
  });
  const base = '/admin/booking-requests/id-1050';
  const handlers: Record<string, (body: unknown) => unknown> = {
    'GET /admin/auth/me': () => ({ id: '1', name: 'Rakib', email: 'a@b.c' }),
    'GET /admin/notifications/unread-count': () => ({ unread_count: 0 }),
    'GET /admin/pricing': () => ({
      group_rates: {
        one_player_cents: 22000,
        two_players_cents: 20000,
        three_players_cents: 19000,
        four_plus_players_cents: 17500,
      },
      deposits: { payment_window_hours: 48 },
    }),
    [`GET ${base}`]: () => detail,
    'GET /admin/schedule/matches': () => ({ next: null, results: schedule }),
    [`POST ${base}/approve`]: done('Approved.'),
    [`POST ${base}/mark-unavailable`]: done('Marked.'),
    [`POST ${base}/deposit-link/resend`]: done('Resent.'),
    ...extra,
  };
  const calls: Call[] = [];
  vi.stubGlobal(
    'fetch',
    vi.fn(async (req: Request) => {
      const name = `${req.method} ${new URL(req.url).pathname}`;
      const text = await req.text();
      const body = text ? (JSON.parse(text) as unknown) : undefined;
      calls.push({ name, body });
      const handler = handlers[name];
      if (!handler) throw new Error(`Not mocked: ${name}`);
      const reply = handler(body);
      return reply instanceof Response ? reply : Response.json(reply);
    }),
  );
  return calls;
}
const posts = (calls: Call[]) =>
  calls.filter(({ name }) => name.startsWith('POST'));
const open = () => renderApp('/booking-requests/id-1050');

beforeEach(() => {
  localStorage.clear();
  session.save({ access_token: 'a', refresh_token: 'r' });
});
afterEach(() => vi.unstubAllGlobals());

it('says when this and other requests put more than 6 players of a team in a match', async () => {
  const label =
    'Match 1: 8 players from NC Courage with R-1047 and R-1052. More than 6: review the booking.';
  serve({
    ...request,
    large_groups: [
      {
        match_number: 1,
        team_name: 'NC Courage',
        player_count: 8,
        request_numbers: ['R-1047', 'R-1052'],
        label,
      },
    ],
  });
  open();

  expect(await screen.findByText('Group over 6 players · review')).toBeVisible();
  expect(screen.getByText(new RegExp(label.replace(/[.]/g, '\\.')))).toBeVisible();
  expect(screen.getByText(/nothing became Team Coverage/)).toBeVisible();
});

it('shows a match of another event at the local time of that event', async () => {
  const arizona = {
    ...overlap('conflict', 'R-1047', 'o1'),
    time_label: '11:30 AM',
  };
  serve(request, [
    scheduled('m1', 'id-1050', 'Sofia Diaz', [arizona]),
    scheduled('m2', 'id-1050', 'Sofia Diaz'),
  ]);
  open();

  expect(
    await screen.findByText(/overlaps R-1047 on Field 3 at 11:30 AM\./),
  ).toBeVisible();
});

it('shows which match clashes, and with what (05)', async () => {
  serve();
  open();

  expect(
    await screen.findByText('Match 1 has a scheduling conflict'),
  ).toBeVisible();
  expect(
    screen.getByText(
      'Match 1 (Sat, Oct 31 · 2:00 PM · Field 5) overlaps R-1046 on Field 3 at 2:30 PM. Match 2 has no conflict. Approve only if sufficient videographer coverage is available for both matches.',
    ),
  ).toBeVisible();
  expect(
    screen.getByRole('link', { name: 'Conflict with R-1046' }),
  ).toHaveAttribute('href', '/booking-requests/id-R-1046');
  expect(screen.getByText('No conflict')).toBeVisible();
  expect(screen.getByText('$800')).toBeVisible();
  expect(screen.getByText('Deposit (2 × $150)')).toBeVisible();
  expect(await screen.findByText(/They have 48 hours to pay/)).toBeVisible();
  // The breadcrumb has the number too.
  expect(
    within(screen.getByRole('navigation', { name: 'Breadcrumb' })).getByText(
      'R-1050',
    ),
  ).toBeVisible();
});

it('does not say "No conflict" when the schedule cannot be read', async () => {
  serve(request, [], {
    'GET /admin/schedule/matches': () =>
      Response.json({ code: 'x', message: 'x' }, { status: 500 }),
  });
  open();
  expect(await screen.findByText('Scheduling conflict')).toBeVisible();
  expect(screen.getByText(/This request overlaps R-1046/)).toBeVisible();
  expect(screen.queryByText('No conflict')).toBeNull();
});

it('approves only the chosen matches (05a)', async () => {
  const calls = serve();
  open();
  const user = userEvent.setup();
  await user.click(
    await screen.findByRole('button', { name: 'Approve & send deposit link' }),
  );
  const dialog = await screen.findByRole('dialog', {
    name: 'Choose matches to approve',
  });
  const boxes = within(dialog).getAllByRole('checkbox');
  expect(boxes[0]).not.toBeChecked();
  expect(boxes[1]).toBeChecked();
  expect(within(dialog).getByText('1 of 2 matches')).toBeVisible();
  expect(within(dialog).getByText('Deposit due now (1 × $150)')).toBeVisible();
  expect(
    within(dialog).getByText(
      /Match 1 will be marked unavailable\. Sofia gets the \$150 deposit link by email \(48 hours to pay\)\./,
    ),
  ).toBeVisible();

  // None chosen: nothing to approve.
  await user.click(boxes[1]!);
  expect(
    within(dialog).getByRole('button', { name: /^Approve/ }),
  ).toBeDisabled();
  await user.click(boxes[0]!);
  await user.click(boxes[1]!);
  expect(within(dialog).getByText('$1,450')).toBeVisible();
  expect(within(dialog).queryByText(/marked unavailable/)).toBeNull();
  expect(posts(calls)).toEqual([]);

  await user.click(boxes[0]!);
  await user.click(
    within(dialog).getByRole('button', { name: 'Approve 1 match $150' }),
  );
  expect(await screen.findByText('Approved.')).toBeVisible();
  expect(posts(calls)).toEqual([
    {
      name: 'POST /admin/booking-requests/id-1050/approve',
      body: { match_ids: ['m2'] },
    },
  ]);
  expect(screen.queryByRole('dialog')).toBeNull();
});

it('asks before approving one match with a conflict (06a)', async () => {
  const calls = serve({
    ...request,
    matches: [match(1, { note: 'Focus on #9.' })],
    match_count: 1,
    deposit_cents: 15000,
  });
  open();
  expect(await screen.findByText('Focus on #9.')).toBeVisible();
  expect(await screen.findByText(/R-1046 \(confirmed\) on/)).toBeVisible();
  const user = userEvent.setup();
  await user.click(
    screen.getByRole('button', { name: 'Approve & send deposit link' }),
  );
  const dialog = await screen.findByRole('dialog', {
    name: 'Approve R-1050 with a conflict?',
  });
  expect(posts(calls)).toEqual([]);
  expect(
    within(dialog).getByText(/R-1046 \(confirmed · Field 3 · 2:30 PM\)/),
  ).toBeVisible();
  await user.click(
    within(dialog).getByRole('button', { name: 'Approve $150' }),
  );
  await waitFor(() => expect(posts(calls)).toHaveLength(1));
  expect(posts(calls)[0]!.body).toBeUndefined();
});

it('lists the other actions in the menu (05c) and sends the reason (07)', async () => {
  const calls = serve();
  open();
  const user = userEvent.setup();
  await user.click(
    await screen.findByRole('button', { name: 'Actions for R-1050' }),
  );
  expect(
    screen.getAllByRole('menuitem').map((item) => item.textContent),
  ).toEqual(['Mark unavailable', 'Edit booking', 'Cancel booking']);
  await user.click(screen.getByRole('menuitem', { name: 'Mark unavailable' }));

  const dialog = await screen.findByRole('dialog');
  expect(
    within(dialog).getByRole('radio', { name: 'Clashes with another booking' }),
  ).toBeChecked();
  await user.type(within(dialog).getByRole('textbox'), 'Crew is full');
  await user.click(
    within(dialog).getByRole('button', { name: 'Mark unavailable' }),
  );
  expect(await screen.findByText('Marked.')).toBeVisible();
  expect(posts(calls)).toEqual([
    {
      name: 'POST /admin/booking-requests/id-1050/mark-unavailable',
      body: { reason: 'schedule_clash', note: 'Crew is full' },
    },
  ]);
});

it('shows why a request is unavailable', async () => {
  serve({
    ...request,
    status: 'unavailable',
    flags: [],
    actions: ['view'],
    unavailability: {
      reason: 'schedule_clash',
      reason_label: 'Clashes with another booking',
      note: 'Crew is full',
    },
  });
  open();
  expect(
    await screen.findByText('Unavailable · Clashes with another booking'),
  ).toBeVisible();
  expect(screen.getByText('Note to customer: Crew is full')).toBeVisible();
});

it('shows the match left out of an approval (05b)', async () => {
  const url = 'http://localhost:3000/v1/pay/abc';
  serve({
    ...request,
    status: 'approved',
    flags: [],
    actions: ['view', 'resend_deposit_link'],
    match_count: 1,
    total_cents: 65000,
    deposit_cents: 15000,
    balance_cents: 50000,
    matches: [
      match(1, {
        unavailable: {
          at: '2026-10-22T19:10:00.000Z',
          conflicts_with: ['R-1046'],
        },
      }),
      match(2),
    ],
    pricing: {
      lines: [
        {
          match_number: 1,
          kind: 'match',
          label: 'Match 1 · Unavailable',
          amount_cents: 0,
        },
        {
          match_number: 2,
          kind: 'match',
          label: 'Match 2 · Team Coverage',
          amount_cents: 65000,
        },
      ],
      deposit_breakdown: '1 match × $150',
      deposit_paid_cents: null,
      balance_paid_cents: null,
      refunded_cents: 0,
    },
    deposit_link: {
      url,
      amount_cents: 15000,
      expires_at: '2026-10-24T19:10:00.000Z',
      is_expired: false,
      sent_at: '2026-10-22T19:10:00.000Z',
    },
    payment_links: [{ url, created_at: '2026-10-22T19:10:00.000Z' }],
  });
  open();
  expect(
    await screen.findByText('Approved · deposit link sent ($150)'),
  ).toBeVisible();
  expect(
    screen.getByText(
      /Match 2 is approved\. Match 1 was marked unavailable \(conflict with R-1046\)\. Sofia Diaz has 48 hours to pay\./,
    ),
  ).toBeVisible();
  const rows = within(
    screen.getByRole('region', { name: 'Matches' }),
  ).getAllByRole('row');
  expect(rows[1]).toHaveTextContent('Unavailable');
  expect(rows[2]).toHaveTextContent('Approved');
  expect(screen.getByText('$0')).toHaveClass('text-muted');
  expect(screen.getByText('Deposit (1 × $150) · due')).toBeVisible();
});

/** Figma 09: approved in full, the deposit is not paid yet. */
const approved = (link: object = {}) => ({
  ...request,
  status: 'approved',
  flags: [],
  approved_at: '2026-10-22T15:10:00.000Z',
  actions: [
    'view',
    'copy_deposit_link',
    'resend_deposit_link',
    'confirm_deposit',
    'mark_unavailable',
    'edit',
    'cancel',
  ],
  deposit_link: {
    url: 'http://localhost:3000/v1/pay/abc',
    amount_cents: 30000,
    expires_at: new Date(Date.now() + 46.5 * 3_600_000).toISOString(),
    is_expired: false,
    sent_at: '2026-10-22T15:10:00.000Z',
    method: 'payment_link',
    method_label: 'Stripe payment link',
    ...link,
  },
});

it('shows the link that is out and resends it (09, 09b)', async () => {
  const calls = serve(approved());
  open();
  expect(
    await screen.findByText('Deposit link sent · 46 h left'),
  ).toBeVisible();
  expect(
    screen.getByText(
      /^Approved Thu, Oct 22 · .* The booking becomes Confirmed automatically when Stripe records the \$300 deposit\.$/,
    ),
  ).toBeVisible();
  expect(screen.getByText('Deposit (2 × $150) · due')).toBeVisible();
  expect(screen.getByText(/Use Confirm deposit only if/)).toBeVisible();
  expect(screen.queryByRole('columnheader', { name: 'Status' })).toBeNull();
  await userEvent.click(
    screen.getByRole('button', { name: 'Resend deposit link' }),
  );
  expect(await screen.findByText('Resent.')).toBeVisible();
  expect(posts(calls)).toHaveLength(1);
});

it('says so when the deposit link was not emailed', async () => {
  serve(approved({ sent_at: null }));
  open();
  expect(
    await screen.findByText('Deposit link not emailed · 46 h left'),
  ).toBeVisible();
  expect(screen.getByText(/The email failed: copy the link/)).toBeVisible();
});

const stripeCheck = 'POST /admin/booking-requests/id-1050/stripe-check';
const confirm = 'POST /admin/booking-requests/id-1050/confirm-deposit';
const refuse = (status: number, code: string, message: string) => () =>
  Response.json({ code, message, details: {} }, { status });

/** Opens the Confirm deposit pop-up from the ⋯ menu. */
async function openConfirm() {
  open();
  const user = userEvent.setup();
  await user.click(
    await screen.findByRole('button', { name: 'Actions for R-1050' }),
  );
  const items = screen.getAllByRole('menuitem').map((item) => item.textContent);
  await user.click(screen.getByRole('menuitem', { name: 'Confirm deposit' }));
  const dialog = within(
    await screen.findByRole('dialog', { name: 'Confirm deposit · R-1050' }),
  );
  return { user, items, dialog };
}

it('confirms a deposit that Stripe has (09c, 10, 10a)', async () => {
  const calls = serve(approved(), undefined, {
    [stripeCheck]: () => ({
      result: 'found',
      message: 'Payment found',
      can_confirm: true,
      expected_cents: 30000,
      payment: {
        payment_id: 'pi_1',
        amount_cents: 30000,
        paid_at: '2026-10-22T20:14:00.000Z',
        method_label: 'Visa ••4417',
        customer_email: null,
      },
      used_for_request_number: null,
    }),
    [confirm]: () => ({
      message: 'Deposit confirmed.',
      email_sent: true,
      booking_request: approved(),
    }),
  });
  const { user, items, dialog } = await openConfirm();
  expect(items).toEqual([
    'Copy deposit link',
    'Confirm deposit',
    'Edit booking',
    'Cancel booking',
  ]);
  expect(dialog.getByText('Stripe payment link · Oct 22')).toBeVisible();
  const button = dialog.getByRole('button', { name: 'Confirm booking' });
  expect(button).toBeDisabled();

  const field = dialog.getByRole('textbox', { name: /Stripe payment ID/ });
  await user.type(field, ' pi_1 {Enter}');
  expect(await dialog.findByText('Payment found in Stripe')).toBeVisible();
  expect(dialog.getByText('$300 · matches the deposit')).toBeVisible();
  expect(dialog.getByText('Visa ••4417')).toBeVisible();
  // Not known to Stripe: no line for it.
  expect(dialog.queryByText('Customer')).toBeNull();
  expect(dialog.getByText(/R-1050 moves to Confirmed/)).toBeVisible();
  expect(button).toBeEnabled();

  // Another payment ID has to be checked first.
  await user.type(field, '2');
  expect(button).toBeDisabled();
  await user.type(field, '{Backspace}');
  await user.click(dialog.getByRole('button', { name: 'Check in Stripe' }));
  await waitFor(() => expect(button).toBeEnabled());

  await user.click(button);
  expect(await screen.findByText('Deposit confirmed.')).toBeVisible();
  expect(screen.queryByRole('dialog')).toBeNull();
  expect(posts(calls)).toEqual([
    { name: stripeCheck, body: { kind: 'deposit', reference: 'pi_1' } },
    { name: stripeCheck, body: { kind: 'deposit', reference: 'pi_1' } },
    { name: confirm, body: { source: 'stripe', reference: 'pi_1' } },
  ]);
});

it.each([
  ['not_found', null, ['No payment found', /stays off until a matching/]],
  [
    'amount_mismatch',
    20000,
    ['Amount doesn’t match the deposit', '$200', 'Still missing', '$100'],
  ],
  ['amount_mismatch', 35000, ['Paid too much', '$50']],
  ['already_used', 30000, ['Payment already used', /the receipt for R-1050/]],
])(
  'keeps Confirm booking off: %s, %s (10b, 10c, 10e)',
  async (result, amount, texts) => {
    serve(approved(), undefined, {
      [stripeCheck]: () => ({
        result,
        message: 'What to do now.',
        can_confirm: false,
        expected_cents: 30000,
        payment: amount && {
          payment_id: 'pi_1',
          amount_cents: amount,
          paid_at: '2026-10-22T20:14:00.000Z',
        },
        used_for_request_number: null,
      }),
    });
    const { user, dialog } = await openConfirm();
    await user.type(
      dialog.getByRole('textbox', { name: /Stripe payment ID/ }),
      'pi_1{Enter}',
    );
    expect(await dialog.findByText('What to do now.')).toBeVisible();
    for (const text of texts) expect(dialog.getByText(text)).toBeVisible();
    expect(
      dialog.getByRole('button', { name: 'Confirm booking' }),
    ).toBeDisabled();
  },
);

it('shows why Stripe could not be checked', async () => {
  serve(approved(), undefined, {
    [stripeCheck]: refuse(503, 'stripe_not_connected', 'Not connected.'),
  });
  const { user, dialog } = await openConfirm();
  await user.type(
    dialog.getByRole('textbox', { name: /Stripe payment ID/ }),
    'pi_1{Enter}',
  );
  expect(await dialog.findByText('Not connected.')).toBeVisible();
});

it('records a payment made outside Stripe (10d)', async () => {
  let reply = refuse(422, 'amount_mismatch', 'Enter the full amount.');
  const calls = serve(approved(), undefined, { [confirm]: () => reply() });
  const { user, dialog } = await openConfirm();
  await user.click(dialog.getByRole('radio', { name: 'Paid outside Stripe' }));
  const amount = dialog.getByRole('textbox', { name: 'Amount received *' });
  const save = dialog.getByRole('button', { name: 'Record payment' });
  expect(amount).toHaveValue('$300');

  await user.clear(amount);
  expect(save).toBeDisabled();
  await user.type(amount, '$1,200.50');
  await user.click(save);
  // Refused: it stays open, says why, and forgets it after the next change.
  expect(await dialog.findByText('Enter the full amount.')).toBeVisible();
  await user.clear(amount);
  await user.type(amount, '300');
  expect(dialog.queryByText('Enter the full amount.')).toBeNull();

  await user.selectOptions(
    dialog.getByRole('combobox', { name: 'Method *' }),
    'Cash',
  );
  await user.type(dialog.getByRole('textbox', { name: /Reference/ }), ' A1 ');
  reply = refuse(409, 'not_allowed', 'R-1050 is already confirmed.');
  await user.click(save);
  // The request itself changed: nothing left to correct.
  expect(await screen.findByText('R-1050 is already confirmed.')).toBeVisible();
  expect(screen.queryByRole('dialog')).toBeNull();

  const today = new Date().toLocaleDateString('en-CA', {
    timeZone: 'America/New_York',
  });
  const body = { source: 'outside_stripe', paid_on: today };
  expect(posts(calls).map((call) => call.body)).toEqual([
    { ...body, amount_cents: 120050, method: 'bank_transfer' },
    { ...body, amount_cents: 30000, method: 'cash', reference: 'A1' },
  ]);
});

it('explains a group rate that is not a conflict (08b)', async () => {
  const player = (n: number, name: string) => ({
    id: `p${n}`,
    name,
    club_team: 'LA Surf',
    league: 'MLS NEXT',
    age_group: 'U15',
    jersey: String(n),
    position: 'Forward',
  });
  serve(
    {
      ...request,
      coverage: 'players',
      services: ['player_highlights'],
      service_label: 'Player Highlights',
      flags: [
        { kind: 'same_match', request_id: 'a', request_number: 'R-1047' },
        { kind: 'same_match', request_id: 'b', request_number: 'R-1052' },
      ],
      players: [player(7, 'Sofia Lopez'), player(10, 'Ava Lopez')],
      matches: [
        match(1, {
          rate_cents: 17500,
          player_count: 2,
          player_ids: ['p7', 'p10'],
        }),
        match(2, { rate_cents: 22000, player_count: 1, player_ids: ['p7'] }),
      ],
    },
    [
      scheduled('m1', 'id-1050', 'Sofia Diaz', [
        overlap('same_match', 'R-1047', 'o1'),
        overlap('same_match', 'R-1052', 'o2'),
      ]),
      scheduled('m2', 'id-1050', 'Sofia Diaz'),
      scheduled('o1', 'id-R-1047', 'Jordan Brooks'),
      scheduled('o2', 'id-R-1052', 'Lena Kim'),
    ],
  );
  open();
  expect(
    await screen.findByText(
      'Match 1 is the same match as R-1047 and R-1052 · group rate, not a conflict',
    ),
  ).toBeVisible();
  expect(
    screen.getByText(/Jordan Brooks \(R-1047\) and Lena Kim \(R-1052\) each/),
  ).toHaveTextContent('each player pays the 4–6 player rate ($175)');
  expect(screen.getByText('Same match · 2 others')).toBeVisible();
  expect(screen.getByText('$175 × 2')).toBeVisible();
  expect(screen.getByRole('row', { name: /Sofia Lopez/ })).toHaveTextContent(
    '1, 2',
  );
});

it('adds an internal note and shows it', async () => {
  const calls = serve(request, undefined, {
    'POST /admin/booking-requests/id-1050/notes': (body) => ({
      message: 'Note added',
      email_sent: null,
      booking_request: {
        ...request,
        internal_notes: [
          {
            id: 'n',
            body: (body as { body: string }).body,
            created_by_name: 'Admin',
            created_at: '2026-10-22T19:10:00.000Z',
          },
        ],
      },
    }),
  });
  open();
  const user = userEvent.setup();
  const box = await screen.findByRole('textbox', { name: 'Internal note' });
  await user.click(screen.getByRole('button', { name: 'Add' }));
  expect(posts(calls)).toEqual([]);

  await user.type(box, 'Call the coach{Enter}');
  expect(await screen.findByText('Call the coach')).toBeVisible();
  expect(box).toHaveValue('');
});

it('sends the balance link from the lime button (20b)', async () => {
  const confirmed = {
    ...request,
    status: 'confirmed',
    deposit_paid_at: '2026-10-22T20:14:00.000Z',
    review_stage: 'review_done',
    review_stage_label: 'Review done',
    balance_link: null,
    flags: [],
    actions: ['view', 'send_balance_link', 'confirm_balance', 'edit', 'cancel'],
  };
  const send = 'POST /admin/booking-requests/id-1050/balance-link/send';
  const calls = serve(confirmed, undefined, {
    [send]: () => ({
      message: 'Balance link sent to sofia.diaz@email.com',
      email_sent: true,
      booking_request: confirmed,
    }),
  });
  open();
  const user = userEvent.setup();
  await user.click(
    await screen.findByRole('button', { name: 'Send balance link' }),
  );
  const dialog = within(
    await screen.findByRole('dialog', { name: 'Send balance link' }),
  );
  expect(dialog.getByText('Balance due').nextElementSibling).toHaveTextContent(
    '$1,150',
  );
  await user.click(dialog.getByRole('button', { name: 'Send link' }));

  expect(
    await screen.findByText('Balance link sent to sofia.diaz@email.com'),
  ).toBeVisible();
  expect(posts(calls)).toEqual([
    { name: send, body: { send_as: 'payment_link' } },
  ]);
});

const balanceDue = {
  ...request,
  status: 'confirmed',
  deposit_paid_at: '2026-10-22T20:14:00.000Z',
  review_stage: 'revisions_done',
  review_stage_label: 'Revisions done',
  pricing: { ...request.pricing, deposit_paid_cents: request.deposit_cents },
  balance_link: null,
  flags: [],
  actions: ['view', 'send_balance_link', 'confirm_balance', 'edit', 'cancel'],
};

it('asks for the balance once the revisions are done (11)', async () => {
  serve(balanceDue);
  open();
  expect(
    await screen.findByText(
      /Revisions are done, collect the \$1,150 balance now\.$/,
    ),
  ).toBeVisible();
  expect(screen.getByText('Balance due')).toBeVisible();
});

it('shows the balance link that is out (13)', async () => {
  serve({
    ...balanceDue,
    balance_link: {
      url: 'https://pay.stripe.com/balance',
      amount_cents: 115000,
      expires_at: '2026-10-29T19:20:00.000Z',
      is_expired: false,
      sent_at: '2026-10-22T19:20:00.000Z',
      method: 'payment_link',
      method_label: 'Stripe payment link',
    },
    actions: [
      'view',
      'resend_balance_link',
      'confirm_balance',
      'edit',
      'cancel',
    ],
  });
  open();
  expect(await screen.findByText('Balance link sent · $1,150')).toBeVisible();
  expect(
    screen.getByText(
      /^Sent to sofia\.diaz@email\.com on .+\. Mark as paid when Stripe or your bank shows the payment\.$/,
    ),
  ).toBeVisible();
  expect(screen.getByText('Balance due · link sent')).toBeVisible();
  expect(
    screen.getByText(
      'The final files are delivered after the balance is paid.',
    ),
  ).toBeVisible();
});

const paidInFull = {
  ...request,
  status: 'confirmed',
  flags: [],
  actions: ['view', 'mark_delivered', 'edit', 'cancel'],
  deposit_paid_at: '2026-10-14T18:08:00.000Z',
  balance_paid_at: '2026-10-22T21:10:00.000Z',
  pricing: {
    ...request.pricing,
    deposit_paid_cents: 30000,
    balance_paid_cents: 115000,
  },
};
const expired = {
  ...request,
  matches: [request.matches[0]],
  status: 'expired',
  flags: [],
  approved_at: '2026-10-17T18:00:00.000Z',
  expired_at: '2026-10-19T18:00:00.000Z',
  actions: ['view', 'resend_deposit_link'],
};
/** R-1054, on the schedule near Match 1 (2:00 PM, Field 5). */
const other = (more: object = {}) => ({
  id: 'o1',
  starts_at: '2026-10-31T18:30:00.000Z',
  time_label: '2:30 PM',
  field: 'Field 6',
  age_group: 'U17',
  status: 'approved',
  status_label: 'Approved',
  booking_request: {
    id: 'id-1054',
    request_number: 'R-1054',
    customer_name: 'Coach Davis',
  },
  overlaps: [],
  ...more,
});
const withRules = {
  'GET /admin/pricing': () => ({
    group_rates: {},
    deposits: { payment_window_hours: 48 },
    conflict_check: { busy_minutes: { U17: 90 }, travel_minutes: 30 },
  }),
};

it('says a booking is paid in full (15)', async () => {
  serve(paidInFull);
  open();
  expect(await screen.findByText('Paid in full · $1,450')).toBeVisible();
  expect(screen.getByText(/Balance of \$1,150 received/)).toBeVisible();
  expect(
    screen.getByText('Paid in full. Nothing left to collect.', {
      exact: false,
    }),
  ).toBeVisible();
  expect(
    screen.getByRole('button', { name: 'Mark as delivered' }),
  ).toBeVisible();
});

it('marks a booking as delivered (15a)', async () => {
  const user = userEvent.setup();
  const calls = serve(paidInFull, [], {
    'POST /admin/booking-requests/id-1050/mark-delivered': () => ({
      message: 'R-1050 marked as delivered',
      email_sent: null,
    }),
  });
  open();
  await user.click(
    await screen.findByRole('button', { name: 'Mark as delivered' }),
  );
  const dialog = screen.getByRole('dialog', {
    name: 'Mark R-1050 as delivered?',
  });
  await user.type(within(dialog).getByRole('textbox'), ' Google Drive ');
  await user.click(
    within(dialog).getByRole('button', { name: 'Mark as delivered' }),
  );
  expect(await screen.findByText('R-1050 marked as delivered')).toBeVisible();
  expect(calls).toContainEqual({
    name: 'POST /admin/booking-requests/id-1050/mark-delivered',
    body: { note: 'Google Drive' },
  });
});

it('does not call a delivered booking paid while its balance is due', async () => {
  serve({
    ...paidInFull,
    status: 'delivered',
    delivered_at: '2026-10-23T15:20:00.000Z',
    balance_paid_at: null,
    pricing: { ...paidInFull.pricing, balance_paid_cents: null },
  });
  open();
  expect(
    await screen.findByText(/^Delivered · Final files sent/),
  ).toBeVisible();
  expect(screen.getByText(/The \$1,150 balance is still due/)).toBeVisible();
  expect(screen.queryByText(/Paid in full/)).toBeNull();
});

it('asks before a new link when the slot was taken (17a)', async () => {
  const user = userEvent.setup();
  const calls = serve(expired, [other()], withRules);
  open();
  expect(
    await screen.findByText('Deposit not paid within 48 hours'),
  ).toBeVisible();
  await user.click(
    screen.getByRole('button', { name: 'Send new deposit link' }),
  );
  const dialog = await screen.findByRole('dialog', {
    name: 'Match 1 now has a conflict',
  });
  expect(within(dialog).getByText('Conflict with R-1054')).toBeVisible();
  const resend = 'POST /admin/booking-requests/id-1050/deposit-link/resend';
  expect(calls.some(({ name }) => name === resend)).toBe(false);
  await user.click(
    within(dialog).getByRole('button', { name: 'Send new link $300' }),
  );
  await waitFor(() =>
    expect(calls.some(({ name }) => name === resend)).toBe(true),
  );
});

it.each([
  ['later that day', { starts_at: '2026-10-31T20:00:00.000Z' }],
  ['only under review', { status: 'pending_review' }],
  [
    'the same game',
    { starts_at: '2026-10-31T18:00:00.000Z', field: 'field 5 ' },
  ],
])('sends a new link at once when the other match is %s', async (_, more) => {
  const user = userEvent.setup();
  const calls = serve(expired, [other(more)], withRules);
  open();
  await user.click(
    await screen.findByRole('button', { name: 'Send new deposit link' }),
  );
  await waitFor(() =>
    expect(calls.map(({ name }) => name)).toContain(
      'POST /admin/booking-requests/id-1050/deposit-link/resend',
    ),
  );
  expect(screen.queryByRole('dialog')).toBeNull();
});
