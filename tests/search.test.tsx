import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { session } from '@/api/session';
import { renderApp } from './helpers';

const request = (number: number, customer_name: string, extra = {}) => ({
  id: `id-${number}`,
  request_number: `R-${number}`,
  customer_name,
  customer_email: 'someone@email.com',
  status: 'pending_review',
  status_label: 'Pending review',
  event_id: 'desert',
  event_name: 'Desert Cup Showcase',
  service_label: 'Player Highlights',
  coverage: 'players',
  player_count: 1,
  match_count: 1,
  players_matches_label: '1 player · 1 match',
  ...extra,
});
const desertCup = {
  id: 'desert',
  name: 'Desert Cup Showcase',
  league_name: 'MLS NEXT',
  dates_label: 'Dec 4–9, 2026',
  location: 'Scottsdale, AZ',
  booking_status: 'accepting',
  request_count: 2,
};
const lena = request(1052, 'Lena Kim');
const jordan = request(1047, 'Jordan Brooks', { status: 'approved' });

type Found = { requests: object[]; events: object[]; count?: number };
const answers: Record<string, Found> = {
  Desert: { requests: [lena, jordan], events: [desertCup] },
  'ECNL Boys': { requests: [lena, jordan], events: [desertCup], count: 8 },
};
let calls: string[];

beforeEach(() => {
  session.save({ access_token: 'a', refresh_token: 'r' });
  calls = [];
  vi.stubGlobal(
    'fetch',
    vi.fn(async ({ url: address }: Request) => {
      const url = new URL(address);
      calls.push(url.pathname + decodeURIComponent(url.search));
      const q = url.searchParams.get('q') ?? '';
      const found = answers[q] ?? { requests: [], events: [] };
      const bodies: Record<string, object> = {
        '/admin/auth/me': { name: 'Rakib', email: 'admin@ballbandars.com' },
        '/admin/notifications/unread-count': { unread_count: 0 },
        '/admin/search': {
          q,
          requests: {
            count: found.count ?? found.requests.length,
            results: found.requests,
          },
          events: { count: found.events.length, results: found.events },
        },
        '/admin/booking-requests': {
          count: 12,
          next: null,
          previous: null,
          results: [],
        },
        '/admin/booking-requests/counts': {
          all: 12,
          pending_review: 2,
          approved: 0,
          confirmed: 9,
          delivered: 0,
          unavailable: 1,
          expired: 0,
          cancelled: 0,
          conflicts: 2,
        },
      };
      const body = bodies[url.pathname];
      return body
        ? Response.json(body)
        : Response.json({ code: 'x', message: 'Not mocked' }, { status: 404 });
    }),
  );
});
afterEach(() => {
  vi.unstubAllGlobals();
  localStorage.clear();
});

/** Opens the pop-up from the sidebar and types. */
async function search(text: string, path = '/events') {
  const router = renderApp(path);
  const user = userEvent.setup();
  await user.click(screen.getByRole('button', { name: /^Search/ }));
  const input = screen.getByRole('combobox', { name: 'Search' });
  if (text) await user.type(input, text);
  return { router, user, input };
}
const searches = () => calls.filter((call) => call.startsWith('/admin/search'));
const address = (router: ReturnType<typeof renderApp>) =>
  router.state.location.pathname +
  decodeURIComponent(router.state.location.search.replaceAll('+', ' '));

it('finds requests and events while typing, with one call (25)', async () => {
  const { input } = await search('Desert');
  const requests = await screen.findByRole('group', { name: 'Requests' });
  const [first, second, ...others] = within(requests).getAllByRole('option');
  expect(others).toHaveLength(0);
  expect(first).toHaveTextContent('R-1052 · Lena Kim');
  expect(first).toHaveTextContent(
    'Desert Cup Showcase · Player Highlights · 1 player · 1 match',
  );
  expect(first).toHaveTextContent('Pending review');
  expect(second).toHaveTextContent('Approved');

  const event = within(screen.getByRole('group', { name: 'Events' })).getByRole(
    'option',
  );
  expect(event).toHaveTextContent('MLS NEXT · Dec 4–9, 2026 · Scottsdale, AZ');
  expect(event).toHaveTextContent('2 requests');

  expect(first).toHaveAttribute('aria-selected', 'true');
  expect(input).toHaveAttribute('aria-activedescendant', first!.id);
  expect(searches()).toEqual(['/admin/search?q=Desert']);
});

it('opens the chosen row with the arrow keys and Enter', async () => {
  const { router, user } = await search('Desert');
  await screen.findByText('R-1052 · Lena Kim');
  await user.keyboard('{ArrowDown}');
  expect(screen.getByRole('option', { name: /Jordan Brooks/ })).toHaveAttribute(
    'aria-selected',
    'true',
  );
  await user.keyboard('{Enter}');
  expect(address(router)).toBe('/booking-requests/id-1047');
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
});

it('goes round from the first row to the last, an event', async () => {
  const { router, user } = await search('Desert');
  await screen.findByText('R-1052 · Lena Kim');
  await user.keyboard('{ArrowUp}{Enter}');
  expect(address(router)).toBe('/events?search=Desert Cup Showcase');
});

it('does not open a result of an earlier text', async () => {
  const { router, user } = await search('Desert');
  await screen.findByText('R-1052 · Lena Kim');
  await user.keyboard(' x{Enter}');
  expect(address(router)).toBe('/events');
  expect(await screen.findByText('No results for “Desert x”')).toBeVisible();
});

it('says when nothing is found (25a)', async () => {
  await search('R-2001');
  expect(await screen.findByText('No results for “R-2001”')).toBeVisible();
  expect(
    screen.getByText('Try a request ID, customer name, email or event.'),
  ).toBeVisible();
  expect(screen.queryByRole('option')).not.toBeInTheDocument();
});

it('searches nothing while the box is empty', async () => {
  const { user, input } = await search('Desert');
  await screen.findByText('R-1052 · Lena Kim');
  await user.clear(input);
  expect(screen.queryByRole('option')).not.toBeInTheDocument();
  await user.type(input, '   ');
  await new Promise((resolve) => setTimeout(resolve, 300));
  expect(searches()).toHaveLength(1);
});

it('closes with the button and with a click outside', async () => {
  const { user } = await search('');
  await user.click(screen.getByRole('button', { name: 'Close' }));
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument();

  await user.click(screen.getByRole('button', { name: 'Search' }));
  await user.click(screen.getByRole('combobox'));
  expect(screen.getByRole('dialog')).toBeVisible();
  await user.click(screen.getByRole('dialog'));
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
});

it('shows every request it found in the list (25b, 25c)', async () => {
  const { router, user } = await search('ECNL Boys');
  await user.click(
    await screen.findByRole('option', { name: 'View all 8 requests' }),
  );
  expect(address(router)).toBe('/booking-requests?search=ECNL Boys');
  expect(
    screen.getByRole('heading', { name: 'Results for “ECNL Boys”' }),
  ).toBeVisible();
  expect(
    screen.getByRole('button', { name: 'Search: ECNL Boys' }),
  ).toHaveTextContent('ECNL Boys');

  // The search stays when the tab and the page change.
  await user.click(
    await screen.findByRole('button', { name: 'Pending review (2)' }),
  );
  await user.click(screen.getByRole('button', { name: 'Next page' }));
  expect(address(router)).toBe(
    '/booking-requests?search=ECNL Boys&tab=pending_review&page=2',
  );
  await waitFor(() =>
    expect(calls.map((call) => call.replaceAll('+', ' '))).toEqual(
      expect.arrayContaining([
        '/admin/booking-requests/counts?search=ECNL Boys',
        '/admin/booking-requests?status=pending_review&search=ECNL Boys&page=2&page_size=10',
      ]),
    ),
  );

  // The file has what the list shows: the search and the tab.
  await user.click(screen.getByRole('button', { name: 'Export CSV' }));
  await waitFor(() =>
    expect(calls.map((call) => call.replaceAll('+', ' '))).toContain(
      '/admin/booking-requests/export.csv?status=pending_review&search=ECNL Boys',
    ),
  );

  await user.click(screen.getByRole('button', { name: 'Clear search' }));
  expect(address(router)).toBe('/booking-requests?tab=pending_review');
  expect(screen.getByRole('heading', { name: 'All requests' })).toBeVisible();
});

it('starts from the search of the list', async () => {
  const { input } = await search('', '/booking-requests?search=Desert');
  expect(input).toHaveValue('Desert');
  expect(await screen.findByText('R-1047 · Jordan Brooks')).toBeVisible();
});
