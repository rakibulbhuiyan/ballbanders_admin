import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import type { PaymentRow } from '@/api/payments';
import { session } from '@/api/session';
import { renderApp, serveApi } from './helpers';

// Each test goes through several pop-ups; the machine can be busy.
vi.setConfig({ testTimeout: 20_000 });

const link = (url: string) => ({
  url,
  amount_cents: 5000,
  expires_at: '2026-10-23T03:00:00.000Z',
  is_expired: false,
  sent_at: '2026-10-22T22:00:00.000Z',
  method: 'payment_link' as const,
  method_label: 'Stripe payment link',
});

const row = (
  number: string,
  status: PaymentRow['status'],
  more: Partial<PaymentRow> = {},
): PaymentRow => ({
  booking_request_id: `id-${number.slice(2)}`,
  request_number: number,
  created_at: '2026-10-10T15:00:00.000Z',
  customer_name: 'Jordan Brooks',
  customer_email: 'j.brooks@example.com',
  event_name: 'Desert Cup Showcase',
  service_label: 'Player Highlights',
  booking_status: 'confirmed',
  status,
  status_label: {
    deposit_due: 'Deposit due',
    balance_due: 'Balance due',
    link_sent: 'Link sent',
    paid_in_full: 'Paid in full',
  }[status],
  total_cents: 20000,
  deposit: {
    amount_cents: 5000,
    paid_at: '2026-10-10T15:00:00.000Z',
    outside_stripe: false,
    label: 'Paid Oct 10',
    link: null,
  },
  balance: {
    amount_cents: 15000,
    full_cents: 15000,
    paid_at: null,
    outside_stripe: false,
    label: null,
    link: null,
  },
  actions: ['view'],
  ...more,
});

/** The rows of Figma 20, one of each status. */
const rows: PaymentRow[] = [
  row('R-1047', 'deposit_due', {
    booking_status: 'approved',
    deposit: {
      amount_cents: 5000,
      paid_at: null,
      outside_stripe: false,
      label: 'Due · 5 h left',
      link: link('http://localhost:3000/v1/pay/Xk3'),
    },
    actions: [
      'view',
      'copy_deposit_link',
      'resend_deposit_link',
      'confirm_deposit',
    ],
  }),
  row('R-1036', 'balance_due', {
    customer_name: 'Emily Carter',
    customer_email: 'emily.c@example.com',
    total_cents: 90000,
    deposit: {
      amount_cents: 15000,
      paid_at: '2026-10-10T15:00:00.000Z',
      outside_stripe: false,
      label: 'Paid Oct 10',
      link: null,
    },
    balance: {
      amount_cents: 75000,
      full_cents: 75000,
      paid_at: null,
      outside_stripe: false,
      label: null,
      link: null,
    },
    actions: ['view', 'send_balance_link', 'confirm_balance'],
  }),
  row('R-1040', 'link_sent', {
    balance: {
      amount_cents: 15000,
      full_cents: 15000,
      paid_at: null,
      outside_stripe: false,
      label: 'Link sent Oct 20',
      link: link('http://localhost:3000/v1/pay/Bal'),
    },
    actions: ['view', 'resend_balance_link', 'confirm_balance'],
  }),
  row('R-1031', 'paid_in_full', {
    booking_status: 'delivered',
    balance: {
      amount_cents: 0,
      full_cents: 15000,
      paid_at: '2026-10-14T15:00:00.000Z',
      outside_stripe: true,
      label: 'Paid Oct 14 · outside Stripe',
      link: null,
    },
  }),
];

/** R-1036 as the pop-ups load it. */
const emily = {
  id: 'id-1036',
  request_number: 'R-1036',
  status: 'confirmed',
  customer_name: 'Emily Carter',
  customer_email: 'emily.c@example.com',
  event_time_zone: 'America/Chicago',
  total_cents: 90000,
  deposit_cents: 15000,
  balance_cents: 75000,
  deposit_link: null,
  balance_link: null,
  actions: ['view', 'send_balance_link', 'confirm_balance'],
};

const base = '/admin/booking-requests/id-1036';
const refuse = (status: number, code: string, message: string) => () =>
  Response.json({ code, message, details: {} }, { status });

/** The API of the page, plus `extra`. Returns the calls and the queries of the list. */
function serve(extra: Record<string, (body: unknown) => unknown> = {}) {
  const lists: string[] = [];
  const counts: string[] = [];
  const calls = serveApi({
    'GET /admin/auth/me': () => ({ id: '1', name: 'Rakib', email: 'a@b.c' }),
    'GET /admin/notifications/unread-count': () => ({ unread_count: 0 }),
    'GET /admin/payments/summary': () => ({
      deposits_due_cents: 15000,
      deposits_paid_cents: 190000,
      balances_collected_cents: 225000,
      unpaid_balance_cents: 222000,
    }),
    'GET /admin/payments/counts': (_body, query) => {
      counts.push(query.toString());
      return query.get('search')
        ? {
            all: 0,
            deposit_due: 0,
            balance_due: 0,
            link_sent: 0,
            paid_in_full: 0,
          }
        : {
            all: 12,
            deposit_due: 2,
            balance_due: 2,
            link_sent: 1,
            paid_in_full: 7,
          };
    },
    'GET /admin/payments': (_body, query) => {
      lists.push(query.toString());
      const found = query.get('search') ? [] : rows;
      return {
        count: found.length === 0 ? 0 : 12,
        next: null,
        previous: null,
        results: found,
      };
    },
    [`GET ${base}`]: () => emily,
    ...extra,
  });
  return { calls, lists, counts };
}

const posts = (calls: { name: string; body: unknown }[]) =>
  calls.filter(({ name }) => name.startsWith('POST'));

/** Opens the ⋯ menu of a row and returns what it lists. */
async function openMenu(
  user: ReturnType<typeof userEvent.setup>,
  number: string,
) {
  await user.click(
    await screen.findByRole('button', { name: `Actions for ${number}` }),
  );
  return screen.getAllByRole('menuitem').map((item) => item.textContent);
}

/** Chooses an action of a row and returns the pop-up it opens. */
async function choose(number: string, action: string, title = action) {
  const user = userEvent.setup();
  renderApp('/payments');
  await openMenu(user, number);
  await user.click(screen.getByRole('menuitem', { name: action }));
  const dialog = within(await screen.findByRole('dialog', { name: title }));
  return { user, dialog };
}

beforeEach(() => {
  localStorage.clear();
  session.save({ access_token: 'a', refresh_token: 'r' });
});
afterEach(() => vi.unstubAllGlobals());

it('shows the counters, the tabs and one payment of each status (20)', async () => {
  const { lists } = serve();
  const user = userEvent.setup();
  const router = renderApp('/payments');

  expect(
    await screen.findByRole('heading', { name: 'Payments', level: 1 }),
  ).toBeVisible();
  const counters = [
    ['Deposits due', '$150'],
    ['Deposits paid', '$1,900'],
    ['Balances collected', '$2,250'],
    ['Unpaid balance', '$2,220'],
  ] as const;
  for (const [label, value] of counters)
    expect(
      (await screen.findByText(label)).nextElementSibling,
    ).toHaveTextContent(value);

  const tabs = within(screen.getByRole('group', { name: 'Filter payments' }));
  expect(
    await tabs.findByRole('button', { name: 'All (12)', pressed: true }),
  ).toBeVisible();
  expect(
    tabs.getAllByRole('button').map((button) => button.textContent),
  ).toEqual([
    'All (12)',
    'Deposit due (2)',
    'Balance due (2)',
    'Link sent (1)',
    'Paid in full (7)',
  ]);

  const table = within(screen.getByRole('table'));
  const line = (number: string) =>
    within(table.getByRole('link', { name: number }).closest('tr')!);
  expect(line('R-1047').getByText('Due · 5 h left')).toBeVisible();
  expect(line('R-1047').getByText('Deposit due')).toBeVisible();
  expect(line('R-1036').getByText('$900')).toBeVisible();
  expect(line('R-1036').getByText('$750')).toBeVisible();
  expect(line('R-1040').getByText('Link sent Oct 20')).toBeVisible();
  // Paid: nothing is left to pay, and it says where the money went.
  expect(line('R-1031').getByText('$0')).toBeVisible();
  expect(
    line('R-1031').getByText('Paid Oct 14 · outside Stripe'),
  ).toBeVisible();
  expect(line('R-1031').getByText('Paid in full')).toBeVisible();
  expect(screen.getByText('Showing 1–6 of 12 payments')).toBeVisible();
  expect(lists).toEqual(['page=1&page_size=6']);

  await user.click(tabs.getByRole('button', { name: 'Link sent (1)' }));
  expect(router.state.location.search).toBe('?tab=link_sent');
  await waitFor(() =>
    expect(lists.at(-1)).toBe('status=link_sent&page=1&page_size=6'),
  );

  await user.click(screen.getByRole('button', { name: 'Page 2' }));
  expect(router.state.location.search).toBe('?tab=link_sent&page=2');
});

it('shows exactly the actions of each status, without Mark unavailable (20a)', async () => {
  serve();
  const user = userEvent.setup();
  renderApp('/payments');

  expect(await openMenu(user, 'R-1047')).toEqual([
    'View request',
    'Copy deposit link',
    'Resend deposit link',
    'Confirm deposit',
  ]);
  await user.keyboard('{Escape}');
  expect(await openMenu(user, 'R-1036')).toEqual([
    'View request',
    'Send balance link',
    'Confirm balance payment',
  ]);
  await user.keyboard('{Escape}');
  expect(await openMenu(user, 'R-1040')).toEqual([
    'View request',
    'Resend balance link',
    'Confirm balance payment',
  ]);
  await user.keyboard('{Escape}');
  expect(await openMenu(user, 'R-1031')).toEqual(['View request']);
});

it('copies the deposit link without a call', async () => {
  const { calls } = serve();
  const { user } = { user: userEvent.setup() };
  renderApp('/payments');
  await openMenu(user, 'R-1047');
  await user.click(screen.getByRole('menuitem', { name: 'Copy deposit link' }));

  expect(await screen.findByText('Deposit link copied')).toBeVisible();
  expect(await navigator.clipboard.readText()).toBe(
    'http://localhost:3000/v1/pay/Xk3',
  );
  expect(posts(calls)).toEqual([]);
});

it('sends the balance as a Stripe invoice and reloads the page (20b)', async () => {
  const { calls, lists } = serve({
    [`POST ${base}/balance-link/send`]: () => ({
      message: 'Balance invoice sent to emily.c@example.com',
      email_sent: true,
      booking_request: emily,
    }),
  });
  const { user, dialog } = await choose('R-1036', 'Send balance link');

  expect(
    await dialog.findByText(/^Emily Carter gets an email at/),
  ).toHaveTextContent(
    'Emily Carter gets an email at emily.c@example.com to pay the rest of R-1036.',
  );
  expect(
    dialog.getByText('Booking total').nextElementSibling,
  ).toHaveTextContent('$900');
  expect(dialog.getByText('Deposit paid').nextElementSibling).toHaveTextContent(
    '$150',
  );
  expect(dialog.getByText('Balance due').nextElementSibling).toHaveTextContent(
    '$750',
  );
  expect(
    dialog.getByRole('radio', { name: /Stripe payment link/ }),
  ).toBeChecked();
  expect(dialog.getByRole('button', { name: 'Send link' })).toBeEnabled();

  await user.click(dialog.getByRole('radio', { name: /Stripe invoice/ }));
  const before = lists.length;
  await user.click(dialog.getByRole('button', { name: 'Send invoice' }));

  expect(
    await screen.findByText('Balance invoice sent to emily.c@example.com'),
  ).toBeVisible();
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  expect(posts(calls)).toEqual([
    { name: `POST ${base}/balance-link/send`, body: { send_as: 'invoice' } },
  ]);
  // The row, the counters and the tab counts.
  await waitFor(() => expect(lists.length).toBeGreaterThan(before));
});

it('resends a balance link as the same kind, without a pop-up', async () => {
  const { calls } = serve({
    'POST /admin/booking-requests/id-1040/balance-link/send': () => ({
      message:
        'Balance link resent to j.brooks@example.com · old link turned off',
      email_sent: true,
      booking_request: emily,
    }),
  });
  const user = userEvent.setup();
  renderApp('/payments');
  await openMenu(user, 'R-1040');
  await user.click(
    screen.getByRole('menuitem', { name: 'Resend balance link' }),
  );

  expect(
    await screen.findByText(
      'Balance link resent to j.brooks@example.com · old link turned off',
    ),
  ).toBeVisible();
  expect(screen.queryByRole('dialog')).toBeNull();
  // No body: the server sends the kind that is out.
  expect(posts(calls)).toEqual([
    {
      name: 'POST /admin/booking-requests/id-1040/balance-link/send',
      body: undefined,
    },
  ]);
});

it('keeps Send balance link open when Stripe does not answer', async () => {
  serve({
    [`POST ${base}/balance-link/send`]: refuse(
      502,
      'stripe_unavailable',
      'Stripe did not answer. Nothing was changed. Try again.',
    ),
  });
  const { user, dialog } = await choose('R-1036', 'Send balance link');
  await user.click(await dialog.findByRole('button', { name: 'Send link' }));

  expect(await dialog.findByRole('alert')).toHaveTextContent(
    'Stripe did not answer. Nothing was changed. Try again.',
  );
  expect(dialog.getByRole('button', { name: 'Send link' })).toBeEnabled();
  // Choosing again clears the old error.
  await user.click(dialog.getByRole('radio', { name: /Stripe invoice/ }));
  expect(dialog.queryByRole('alert')).toBeNull();
});

it('closes Send balance link when the balance is already paid (409)', async () => {
  serve({
    [`POST ${base}/balance-link/send`]: refuse(
      409,
      'no_balance_due',
      'R-1036 has no balance to pay.',
    ),
  });
  const { user, dialog } = await choose('R-1036', 'Send balance link');
  await user.click(await dialog.findByRole('button', { name: 'Send link' }));

  expect(
    await screen.findByText('R-1036 has no balance to pay.'),
  ).toBeVisible();
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
});

it('confirms a balance that Stripe has (20c)', async () => {
  const { calls } = serve({
    [`POST ${base}/stripe-check`]: () => ({
      result: 'found',
      message: 'Payment found · $750 paid Oct 22',
      can_confirm: true,
      expected_cents: 75000,
      payment: {
        payment_id: 'pi_9',
        amount_cents: 75000,
        paid_at: '2026-10-22T20:14:00.000Z',
        method_label: 'Visa ••4417',
        customer_email: 'emily.c@example.com',
      },
      used_for_request_number: null,
    }),
    [`POST ${base}/confirm-balance`]: () => ({
      message: 'R-1036 paid in full · $750 balance received',
      email_sent: true,
      booking_request: emily,
    }),
  });
  const { user, dialog } = await choose(
    'R-1036',
    'Confirm balance payment',
    'Confirm balance payment · R-1036',
  );

  expect(
    (await dialog.findByText('Balance due')).nextElementSibling,
  ).toHaveTextContent('$750');
  expect(dialog.getByText('Sent as').nextElementSibling).toHaveTextContent(
    'No link',
  );
  expect(
    dialog.getByText(
      'Confirm payment turns on once Stripe finds the full balance.',
    ),
  ).toBeVisible();
  const button = dialog.getByRole('button', { name: 'Confirm payment' });
  expect(button).toBeDisabled();

  await user.type(
    dialog.getByRole('textbox', { name: /Stripe payment ID/ }),
    'pi_9{Enter}',
  );
  expect(await dialog.findByText('$750 · matches the balance')).toBeVisible();
  expect(dialog.getByText('emily.c@example.com')).toBeVisible();
  expect(dialog.getByText(/R-1036 moves to Paid in full/)).toBeVisible();
  await user.click(button);

  expect(
    await screen.findByText('R-1036 paid in full · $750 balance received'),
  ).toBeVisible();
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  expect(posts(calls)).toEqual([
    {
      name: `POST ${base}/stripe-check`,
      body: { kind: 'balance', reference: 'pi_9' },
    },
    {
      name: `POST ${base}/confirm-balance`,
      body: { source: 'stripe', reference: 'pi_9' },
    },
  ]);
});

it('keeps Confirm payment off when the Stripe payment is too small (20d)', async () => {
  serve({
    [`POST ${base}/stripe-check`]: () => ({
      result: 'amount_mismatch',
      message: 'This payment is $500, but the balance is $750.',
      can_confirm: false,
      expected_cents: 75000,
      payment: {
        payment_id: 'pi_5',
        amount_cents: 50000,
        paid_at: '2026-10-22T20:14:00.000Z',
        method_label: null,
        customer_email: null,
      },
      used_for_request_number: null,
    }),
  });
  const { user, dialog } = await choose(
    'R-1036',
    'Confirm balance payment',
    'Confirm balance payment · R-1036',
  );
  await user.type(
    await dialog.findByRole('textbox', { name: /Stripe payment ID/ }),
    'pi_5{Enter}',
  );

  expect(
    await dialog.findByText('Amount doesn’t match the balance'),
  ).toBeVisible();
  expect(
    dialog.getByText('Still missing').nextElementSibling,
  ).toHaveTextContent('$250');
  expect(
    dialog.getByText('This payment is $500, but the balance is $750.'),
  ).toBeVisible();
  expect(
    dialog.getByRole('button', { name: 'Confirm payment' }),
  ).toBeDisabled();
});

it('records a balance paid outside Stripe, after a part payment is refused (20e)', async () => {
  let answer = refuse(
    422,
    'amount_mismatch',
    'Record the full balance, $750. Part payments are not supported.',
  );
  const { calls } = serve({
    [`POST ${base}/confirm-balance`]: () => answer(),
  });
  const { user, dialog } = await choose(
    'R-1036',
    'Confirm balance payment',
    'Confirm balance payment · R-1036',
  );
  await user.click(await dialog.findByText('Paid outside Stripe'));

  const amount = dialog.getByRole('textbox', { name: 'Amount received *' });
  expect(amount).toHaveValue('$750');
  await user.clear(amount);
  await user.type(amount, '500');
  await user.selectOptions(
    dialog.getByRole('combobox', { name: 'Method *' }),
    'Cash',
  );
  await user.click(dialog.getByRole('button', { name: 'Record payment' }));
  expect(await dialog.findByRole('alert')).toHaveTextContent(
    'Record the full balance, $750. Part payments are not supported.',
  );

  // Correcting the amount clears the error.
  await user.clear(amount);
  await user.type(amount, '750');
  expect(dialog.queryByRole('alert')).toBeNull();
  answer = () =>
    Response.json({
      message: 'R-1036 paid in full · $750 balance received',
      email_sent: true,
      booking_request: emily,
    });
  await user.click(dialog.getByRole('button', { name: 'Record payment' }));

  expect(
    await screen.findByText('R-1036 paid in full · $750 balance received'),
  ).toBeVisible();
  const today = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Chicago',
  }).format(new Date());
  expect(posts(calls).map(({ body }) => body)).toEqual([
    {
      source: 'outside_stripe',
      amount_cents: 50000,
      paid_on: today,
      method: 'cash',
    },
    {
      source: 'outside_stripe',
      amount_cents: 75000,
      paid_on: today,
      method: 'cash',
    },
  ]);
});

it('searches as you type, and keeps the search in the address', async () => {
  const { lists, counts } = serve();
  const user = userEvent.setup();
  const router = renderApp('/payments?tab=balance_due');
  await screen.findByRole('link', { name: 'R-1047' });

  await user.type(
    screen.getByRole('searchbox', { name: 'Search payments' }),
    'emily',
  );
  expect(
    // The search waits 300 ms for the typing to stop; a busy machine adds to that.
    await screen.findByRole(
      'heading',
      { name: 'Results for “emily”' },
      { timeout: 4000 },
    ),
  ).toBeVisible();
  expect(router.state.location.search).toBe('?search=emily&tab=balance_due');
  await waitFor(() =>
    expect(lists.at(-1)).toBe(
      'status=balance_due&search=emily&page=1&page_size=6',
    ),
  );
  await waitFor(() => expect(counts.at(-1)).toBe('search=emily'));
  // One search once typing stops, not one per letter.
  expect(lists.filter((query) => query.includes('search='))).toHaveLength(1);
  expect(await screen.findByText('No payments match “emily”.')).toBeVisible();
  expect(
    screen.getByRole('button', { name: 'Balance due (0)', pressed: true }),
  ).toBeVisible();
});
