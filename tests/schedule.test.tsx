import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { session } from '@/api/session';
import { renderApp } from './helpers';

const PENDING = ['view', 'approve', 'mark_unavailable'];
const dayLabels: Record<string, string> = {
  '2026-10-24': 'Sat, Oct 24',
  '2026-10-25': 'Sun, Oct 25',
};

/** A match on the schedule. `number` is its request, and makes the ids. */
const match = (number: number, date = '2026-10-24', extra = {}) => ({
  id: `m${number}`,
  date,
  day_label: dayLabels[date],
  starts_at: '2026-10-24T17:00:00.000Z',
  time_label: '1:00 PM',
  time_zone: 'America/New_York',
  field: 'Field 1',
  team_name: `Team ${number}`,
  age_group: 'U15',
  opponent: 'Real Salt Lake',
  note: null,
  event: { id: 'mls', name: 'MLS NEXT Flex' },
  booking_request: {
    id: `id-${number}`,
    request_number: `R-${number}`,
    customer_name: 'Liam Carter',
    match_count: 1,
    flags: [],
    deposit_link: null,
  },
  service_label: 'Highlight + Raw',
  service_detail: '1 player · #7 Winger',
  status: 'confirmed',
  status_label: 'Confirmed',
  overlaps: [],
  actions: ['view', 'send_balance_link', 'confirm_balance'],
  ...extra,
});
type Match = ReturnType<typeof match>;

const tabs = [
  { event_id: 'mls', name: 'MLS NEXT Flex' },
  { event_id: 'ecnl', name: 'ECNL Boys Showcase' },
];
const overviews: Record<string, object> = {
  '': {
    view: 'upcoming',
    title: 'Next 7 days',
    range_label: 'Sat, Oct 24 – Fri, Oct 30',
    event: null,
    tabs,
  },
  ecnl: {
    view: 'event',
    title: 'ECNL Boys Showcase',
    range_label: null,
    event: {
      id: 'ecnl',
      name: 'ECNL Boys Showcase',
      dates_label: 'Oct 30–Nov 1, 2026',
      location: 'Richmond, VA',
    },
    tabs,
  },
  // It has ended, so it has no tab.
  fall: {
    view: 'event',
    title: 'ECNL Fall Classic',
    range_label: null,
    event: {
      id: 'fall',
      name: 'ECNL Fall Classic',
      dates_label: 'Dec 30, 2026–Jan 2, 2027',
      location: 'Dallas, TX',
    },
    tabs,
  },
};

type Handler = (request: Request) => unknown;

/** The API with these matches per event ('' is Upcoming), 10 a page like the real one. */
function serve(
  schedules: Record<string, Match[]>,
  extra: Record<string, Handler> = {},
) {
  const read = (request: Request) => {
    const query = new URL(request.url).searchParams;
    const id = query.get('event_id') ?? '';
    const rows = schedules[id];
    const matches =
      query.get('confirmed_only') === 'true'
        ? rows?.filter(({ status }) => status === 'confirmed')
        : rows;
    return { query, id, matches };
  };
  const notFound = () =>
    Response.json(
      { code: 'event_not_found', message: 'This event does not exist.' },
      { status: 404 },
    );
  const handlers: Record<string, Handler> = {
    'GET /admin/auth/me': () => ({ id: '1', name: 'Rakib', email: 'a@b.c' }),
    'GET /admin/notifications/unread-count': () => ({ unread_count: 0 }),
    'GET /admin/schedule/overview': (request) => {
      const { id, matches } = read(request);
      if (!matches) return notFound();
      return { ...overviews[id], match_count: matches.length };
    },
    'GET /admin/schedule/matches': (request) => {
      const { query, matches } = read(request);
      if (!matches) return notFound();
      const page = Number(query.get('page'));
      const size = Number(query.get('page_size'));
      return {
        count: matches.length,
        next: page * size < matches.length ? 'http://next' : null,
        previous: null,
        results: matches
          .map((row) => ({
            ...row,
            day_match_count: matches.filter(({ date }) => date === row.date)
              .length,
          }))
          .slice((page - 1) * size, page * size),
      };
    },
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

const range = (from: number, length: number, date?: string) =>
  Array.from({ length }, (_, index) => match(from + index, date));
const day = (name: string) => screen.findByRole('region', { name });
/** The request numbers on screen. */
const shown = () =>
  screen.getAllByRole('link', { name: /^R-/ }).map((link) => link.textContent);

beforeEach(() => {
  localStorage.clear();
  session.save({ access_token: 'a', refresh_token: 'r' });
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

it('shows the next 7 days, day by day, 3 matches a day', async () => {
  serve({
    '': [
      match(1040, undefined, { note: 'Film from the east sideline.' }),
      ...range(1041, 4),
      match(1050, '2026-10-25'),
    ],
  });
  renderApp('/schedule');

  const saturday = await day('Sat, Oct 24');
  expect(
    await screen.findByText(
      'Sat, Oct 24 – Fri, Oct 30 · 6 matches · all events',
    ),
  ).toBeVisible();
  expect(screen.getByRole('button', { name: 'Upcoming' })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  const [, first] = within(saturday).getAllByRole('row');
  for (const text of [
    '1:00 PM',
    'Field 1',
    'Team 1040',
    'U15',
    'vs Real Salt Lake · MLS NEXT Flex',
    'Liam Carter',
    'Highlight + Raw',
    '1 player · #7 Winger',
    'Confirmed',
    '—',
  ])
    expect(within(first!).getByText(text)).toBeVisible();
  expect(first).toHaveTextContent('Note: Film from the east sideline.');
  expect(within(first!).getByRole('link', { name: 'R-1040' })).toHaveAttribute(
    'href',
    '/booking-requests/id-1040',
  );
  expect(shown()).toEqual(['R-1040', 'R-1041', 'R-1042', 'R-1050']);
  // Everything is loaded.
  expect(screen.queryByText(/^Showing/)).not.toBeInTheDocument();

  await userEvent.click(
    within(saturday).getByRole('button', { name: 'Show 2 more matches' }),
  );
  expect(shown()).toHaveLength(6);
  await userEvent.click(
    within(saturday).getByRole('button', { name: 'Show fewer matches' }),
  );
  expect(shown()).toHaveLength(4);
});

it('loads more until there is something new to see', async () => {
  // Pages 1 and 2 are one long day, so page 2 alone would change nothing on screen.
  const calls = serve({
    '': [...range(1001, 20), ...range(1101, 2, '2026-10-25')],
  });
  renderApp('/schedule');

  expect(
    await screen.findByText('Showing 3 of 22 upcoming matches'),
  ).toBeVisible();
  await userEvent.click(
    screen.getByRole('button', { name: 'Load more matches' }),
  );
  await day('Sun, Oct 25');
  expect(shown()).toEqual(['R-1001', 'R-1002', 'R-1003', 'R-1101', 'R-1102']);
  expect(calls.filter((call) => call.includes('/matches?'))).toEqual([
    'GET /admin/schedule/matches?page=1&page_size=10',
    'GET /admin/schedule/matches?page=2&page_size=10',
    'GET /admin/schedule/matches?page=3&page_size=10',
  ]);
  expect(
    screen.queryByRole('button', { name: 'Load more matches' }),
  ).not.toBeInTheDocument();
});

it('opens a whole day, also the part that is not loaded yet', async () => {
  serve({ '': range(1001, 14) });
  renderApp('/schedule');

  await userEvent.click(
    await screen.findByRole('button', { name: 'Show 11 more matches' }),
  );
  await waitFor(() => expect(shown()).toHaveLength(14));
  expect(
    screen.getByRole('button', { name: 'Show fewer matches' }),
  ).toBeVisible();
});

it('keeps what is on screen when loading more fails', async () => {
  const calls = serve({ '': range(1001, 12) });
  renderApp('/schedule');
  const button = await screen.findByRole('button', {
    name: 'Load more matches',
  });

  vi.stubGlobal(
    'fetch',
    vi.fn(async () =>
      Response.json({ code: 'x', message: 'Try later.' }, { status: 500 }),
    ),
  );
  await userEvent.click(button);
  expect(await screen.findByText('Try later.')).toBeVisible();
  expect(shown()).toHaveLength(3);
  expect(button).toBeEnabled();
  expect(calls.length).toBeGreaterThan(0);
});

it('shows one event, with its overlaps', async () => {
  const overlap = (kind: string, number: number, detail: string | null) => ({
    kind,
    request_number: `R-${number}`,
    match_id: `m${number}`,
    detail,
  });
  serve({
    '': [match(1040)],
    ecnl: [
      match(1050, undefined, {
        status: 'pending_review',
        overlaps: [overlap('conflict', 1046, 'At 2:30 PM · Field 3')],
      }),
      match(1046, undefined, {
        status: 'paid_in_full',
        overlaps: [overlap('same_match', 1052, null)],
      }),
    ],
  });
  const router = renderApp('/schedule');

  await userEvent.click(
    await screen.findByRole('button', { name: 'ECNL Boys Showcase' }),
  );
  expect(await screen.findByText('Oct 30–Nov 1 · Richmond, VA')).toBeVisible();
  expect(router.state.location.search).toBe('?event=ecnl');
  const [, first, second] = await screen.findAllByRole('row');
  expect(first).toHaveTextContent(
    'Pending reviewConflict with R-1046At 2:30 PM · Field 3',
  );
  expect(second).toHaveTextContent('Paid in fullSame match as R-1052');
});

it('adds a tab for an event that has ended', async () => {
  serve({ fall: [match(1034)] });
  renderApp('/schedule?event=fall');
  expect(
    await screen.findByRole('button', { name: 'ECNL Fall Classic' }),
  ).toHaveAttribute('aria-pressed', 'true');
  expect(
    screen.getByText('Dec 30, 2026–Jan 2, 2027 · Dallas, TX'),
  ).toBeVisible();
});

it('asks before approving when another match of the request clashes', async () => {
  const row = match(1050, undefined, { actions: PENDING });
  const calls = serve(
    {
      '': [
        {
          ...row,
          booking_request: {
            ...row.booking_request,
            flags: [
              { kind: 'conflict', request_id: 'x', request_number: 'R-1046' },
            ] as never[],
          },
        },
      ],
    },
    // The pop-up loads the request. What it shows is tested with the request page.
    {
      'GET /admin/booking-requests/id-1050': () =>
        Response.json({ code: 'x', message: 'Not here.' }, { status: 500 }),
    },
  );
  renderApp('/schedule');

  await userEvent.click(
    await screen.findByRole('button', { name: 'Actions for R-1050' }),
  );
  expect(
    screen.getAllByRole('menuitem').map((item) => item.textContent),
  ).toEqual([
    'View request',
    'Approve & send deposit link',
    'Mark unavailable',
  ]);
  await userEvent.click(
    screen.getByRole('menuitem', { name: 'Approve & send deposit link' }),
  );
  expect(await screen.findByRole('dialog')).toBeVisible();
  expect(calls.filter((call) => call.startsWith('POST'))).toEqual([]);
});

it('approves from the menu and reloads the schedule', async () => {
  let approved = false;
  const row = match(1051, undefined, { actions: PENDING });
  const calls = serve(
    { '': [row] },
    {
      'POST /admin/booking-requests/id-1051/approve': () => {
        approved = true;
        return { message: 'R-1051 approved', email_sent: true };
      },
    },
  );
  renderApp('/schedule');

  await userEvent.click(
    await screen.findByRole('button', { name: 'Actions for R-1051' }),
  );
  const before = calls.length;
  await userEvent.click(
    screen.getByRole('menuitem', { name: 'Approve & send deposit link' }),
  );
  expect(await screen.findByText('R-1051 approved')).toBeVisible();
  expect(approved).toBe(true);
  await waitFor(() =>
    expect(calls.slice(before)).toEqual(
      expect.arrayContaining([
        'GET /admin/schedule/overview',
        'GET /admin/schedule/matches?page=1&page_size=10',
      ]),
    ),
  );
});

it('copies the deposit link of an approved request', async () => {
  const row = match(1047, undefined, {
    status: 'approved',
    actions: ['view', 'copy_deposit_link'],
  });
  serve({
    '': [
      {
        ...row,
        booking_request: {
          ...row.booking_request,
          deposit_link: { url: 'http://pay/abc' } as never,
        },
      },
    ],
  });
  renderApp('/schedule');
  const user = userEvent.setup();
  await user.click(
    await screen.findByRole('button', { name: 'Actions for R-1047' }),
  );
  await user.click(screen.getByRole('menuitem', { name: 'Copy deposit link' }));
  expect(await screen.findByText('Deposit link copied')).toBeVisible();
  expect(await navigator.clipboard.readText()).toBe('http://pay/abc');
});

it('shows only the confirmed matches, in the address and the CSV too (18c)', async () => {
  const pending = { status: 'pending_review', status_label: 'Pending review' };
  const calls = serve(
    {
      '': [match(1040), match(1041, '2026-10-24', pending)],
      ecnl: [match(1042, '2026-10-24', pending)],
    },
    {
      'GET /admin/schedule/export.csv': () =>
        new Response('Date', {
          headers: { 'Content-Disposition': 'attachment; filename="s.csv"' },
        }),
    },
  );
  URL.createObjectURL = () => 'blob:csv';
  URL.revokeObjectURL = () => undefined;
  vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(
    () => undefined,
  );
  const router = renderApp('/schedule');
  await day('Sat, Oct 24');
  expect(shown()).toEqual(['R-1040', 'R-1041']);
  expect(screen.getByRole('button', { name: 'All matches' })).toHaveAttribute(
    'aria-pressed',
    'true',
  );

  await userEvent.click(screen.getByRole('button', { name: 'Confirmed only' }));
  await waitFor(() => expect(shown()).toEqual(['R-1040']));
  // The header still counts every match.
  expect(
    screen.getByText('Sat, Oct 24 – Fri, Oct 30 · 2 matches · all events'),
  ).toBeVisible();
  expect(router.state.location.search).toBe('?show=confirmed');
  await userEvent.click(screen.getByRole('button', { name: 'Export CSV' }));
  expect(await screen.findByText('s.csv downloaded · 1 match')).toBeVisible();
  expect(calls).toContain('GET /admin/schedule/export.csv?confirmed_only=true');

  // None at this event: the switch stays, to go back.
  await userEvent.click(
    screen.getByRole('button', { name: 'ECNL Boys Showcase' }),
  );
  expect(
    await screen.findByText('No confirmed matches at this event yet'),
  ).toBeVisible();
  await userEvent.click(screen.getByRole('button', { name: 'All matches' }));
  expect(await screen.findByRole('link', { name: 'R-1042' })).toBeVisible();
});

it('counts the confirmed matches on screen (18f)', async () => {
  serve({ '': [...range(1001, 6), ...range(1007, 6, '2026-10-25')] });
  renderApp('/schedule?show=confirmed');
  expect(await screen.findByText('Showing 6 confirmed matches')).toBeVisible();
  expect(
    screen.getByRole('button', { name: 'Load more matches' }),
  ).toBeVisible();
});

it('says so when there are no matches', async () => {
  serve({ '': [], ecnl: [] });
  renderApp('/schedule');
  expect(
    await screen.findByText(
      'Sat, Oct 24 – Fri, Oct 30 · no matches yet · all events',
    ),
  ).toBeVisible();
  expect(screen.getByText('No matches in the next 7 days')).toBeVisible();
  expect(screen.getByText(/Pick an event above/)).toBeVisible();
  expect(
    screen.queryByRole('button', { name: 'Export CSV' }),
  ).not.toBeInTheDocument();

  await userEvent.click(
    screen.getByRole('button', { name: 'ECNL Boys Showcase' }),
  );
  expect(await screen.findByText('No matches at this event yet')).toBeVisible();
});

it('says so when the event does not exist, and leads back', async () => {
  serve({ '': [match(1040)] });
  renderApp('/schedule?event=nope');
  expect(await screen.findByRole('alert')).toHaveTextContent(
    'This event does not exist.',
  );
  await userEvent.click(screen.getByRole('button', { name: 'Upcoming' }));
  expect(await screen.findByRole('link', { name: 'R-1040' })).toBeVisible();
});

it('downloads the matches of the tab as a CSV', async () => {
  const calls = serve(
    { ecnl: range(1001, 2) },
    {
      'GET /admin/schedule/export.csv': () =>
        new Response('Date', {
          headers: {
            'Content-Disposition':
              'attachment; filename="coverage-schedule-2026-10-22.csv"',
          },
        }),
    },
  );
  URL.createObjectURL = () => 'blob:csv';
  URL.revokeObjectURL = () => undefined;
  vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(
    () => undefined,
  );
  renderApp('/schedule?event=ecnl');

  await userEvent.click(
    await screen.findByRole('button', { name: 'Export CSV' }),
  );
  expect(
    await screen.findByText(
      'coverage-schedule-2026-10-22.csv downloaded · 2 matches',
    ),
  ).toBeVisible();
  expect(calls).toContain('GET /admin/schedule/export.csv?event_id=ecnl');
});
