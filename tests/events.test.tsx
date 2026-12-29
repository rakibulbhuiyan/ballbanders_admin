import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { uploadEventImage, type EventRow } from '@/api/events';
import { session } from '@/api/session';
import { mockApi, renderApp } from './helpers';

// Vitest cannot send a jsdom file, so one test answers for the upload. The rest is the real code.
vi.mock('@/api/events', { spy: true });

const EVENTS = '/admin/events';
const IMAGES = '/admin/event-images';

const image = {
  id: 'image-1',
  url: 'http://localhost:3000/media/event-images/image-1',
  file_name: 'mls-next-flex.jpg',
  width: 1200,
  height: 800,
  size_bytes: 655_360,
};
const flex: EventRow = {
  id: 'event-1',
  name: 'MLS NEXT Flex',
  league: { id: 'mls_next', name: 'MLS NEXT' },
  starts_on: '2026-10-24',
  ends_on: '2026-10-26',
  unavailable_days: [],
  dates_label: 'Oct 24–26, 2026',
  location: 'Boyds, MD',
  time_zone: 'America/New_York',
  image,
  booking_status: 'accepting',
  booking_status_label: 'Accepting',
  has_ended: false,
  request_count: 6,
  actions: ['edit', 'view_coverage_schedule', 'close_bookings'],
  created_at: '2026-10-01T10:00:00.000Z',
  updated_at: '2026-10-01T10:00:00.000Z',
};
const kickoff: EventRow = {
  ...flex,
  id: 'event-2',
  name: 'ECNL Spring Kickoff',
  league: { id: 'ecnl_girls', name: 'ECNL Girls' },
  booking_status: 'coming_soon',
  booking_status_label: 'Coming soon',
  request_count: 0,
  actions: [
    'edit',
    'view_coverage_schedule',
    'open_bookings',
    'close_bookings',
  ],
};
const classic: EventRow = {
  ...flex,
  id: 'event-3',
  name: 'ECNL Fall Classic',
  booking_status: 'closed',
  booking_status_label: 'Closed',
  request_count: 14,
  actions: ['edit', 'view_coverage_schedule', 'open_bookings'],
};

const ok = (body: unknown, status = 200) => ({ status, body });
const page = (results: unknown[], count = results.length) =>
  ok({ count, next: null, previous: null, results });
const refused = (fields: Record<string, string[]>) =>
  ok(
    {
      code: 'validation_failed',
      message: 'Some fields are not valid.',
      details: { fields },
    },
    400,
  );
const leagues = () =>
  page([
    { id: 'mls_next', name: 'MLS NEXT' },
    { id: 'ecnl_boys', name: 'ECNL Boys' },
    { id: 'ecnl_girls', name: 'ECNL Girls' },
  ]);

beforeEach(() =>
  session.save({ access_token: 'access-1', refresh_token: 'refresh-1' }),
);
afterEach(() => {
  vi.unstubAllGlobals();
  localStorage.clear();
});

function openEvents(
  replies: Parameters<typeof mockApi>[0] = {},
  path = '/events',
) {
  const fetchMock = mockApi({
    '/admin/auth/me': [
      ok({ name: 'Ballbandars', email: 'admin@ballbandars.com' }),
    ],
    '/admin/notifications/unread-count': [ok({ unread_count: 0 })],
    '/admin/leagues': [leagues()],
    [EVENTS]: [page([flex, kickoff, classic])],
    ...replies,
  });
  const router = renderApp(path);
  const sent = (pathname: string, method: string) =>
    fetchMock.mock.calls
      .map(([request]) => request as Request)
      .filter(
        (request) =>
          new URL(request.url).pathname === pathname &&
          request.method === method,
      );
  return { router, sent };
}

async function openMenu(name: string) {
  await userEvent.click(
    await screen.findByRole('button', { name: `Actions for ${name}` }),
  );
  return screen.getByRole('menu');
}
const menuLabels = (menu: HTMLElement) =>
  within(menu)
    .getAllByRole('menuitem')
    .map((item) => item.textContent);

const photo = (bytes = 2048) => {
  const file = new File(['x'], 'kickoff.png', { type: 'image/png' });
  Object.defineProperty(file, 'size', { value: bytes });
  return file;
};

it('lists the events (19)', async () => {
  openEvents();
  const row = (await screen.findByText('MLS NEXT Flex')).closest('tr')!;
  expect(
    within(row)
      .getAllByRole('cell')
      .slice(0, 6)
      .map((cell) => cell.textContent),
  ).toEqual([
    'MLS NEXT Flex',
    'MLS NEXT',
    'Oct 24–26, 2026',
    'Boyds, MD',
    '6',
    'Accepting',
  ]);
  expect(screen.getByRole('heading', { name: 'All events' })).toBeVisible();
  // One page: no page buttons.
  expect(
    screen.queryByRole('navigation', { name: 'Pages' }),
  ).not.toBeInTheDocument();
});

it('offers what each status allows (19a, 19e)', async () => {
  const { router } = openEvents();
  expect(menuLabels(await openMenu('ECNL Spring Kickoff'))).toEqual([
    'Edit event',
    'View coverage schedule',
    'Open bookings',
    'Close bookings',
  ]);
  await userEvent.keyboard('{Escape}');
  expect(menuLabels(await openMenu('ECNL Fall Classic'))).toEqual([
    'Edit event',
    'View coverage schedule',
    'Reopen bookings',
  ]);
  await userEvent.keyboard('{Escape}');

  const menu = await openMenu('MLS NEXT Flex');
  await userEvent.click(
    within(menu).getByRole('menuitem', { name: 'View coverage schedule' }),
  );
  expect(router.state.location.pathname).toBe('/schedule');
  expect(router.state.location.search).toBe('?event=event-1');
});

it('closes the bookings after a check (19d, 19f)', async () => {
  const CLOSE = `${EVENTS}/event-1/close-bookings`;
  const closed = {
    ...flex,
    booking_status: 'closed',
    booking_status_label: 'Closed',
  };
  const { sent } = openEvents({
    [EVENTS]: [page([flex]), page([closed])],
    [CLOSE]: [
      ok({ message: 'Bookings closed for MLS NEXT Flex', event: closed }),
    ],
  });
  const menu = await openMenu('MLS NEXT Flex');
  await userEvent.click(
    within(menu).getByRole('menuitem', { name: 'Close bookings' }),
  );

  const dialog = screen.getByRole('dialog', {
    name: 'Close bookings for MLS NEXT Flex?',
  });
  expect(dialog).toHaveTextContent(
    'Customers won’t be able to request coverage for this event. The 6 existing requests aren’t affected.',
  );
  expect(sent(CLOSE, 'POST')).toHaveLength(0);
  await userEvent.click(
    within(dialog).getByRole('button', { name: 'Close bookings' }),
  );

  expect(
    await screen.findByText('Bookings closed for MLS NEXT Flex'),
  ).toBeVisible();
  expect(await screen.findByText('Closed')).toBeVisible();
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
});

it('reopens the bookings at once, and says why when it cannot', async () => {
  const OPEN = `${EVENTS}/event-3/open-bookings`;
  openEvents({
    [EVENTS]: [page([classic]), page([classic])],
    [OPEN]: [
      ok({ code: 'event_ended', message: 'This event has ended.' }, 409),
    ],
  });
  const menu = await openMenu('ECNL Fall Classic');
  await userEvent.click(
    within(menu).getByRole('menuitem', { name: 'Reopen bookings' }),
  );
  expect(await screen.findByText('This event has ended.')).toBeVisible();
});

it('adds an event (19b, 19b1)', async () => {
  const user = userEvent.setup();
  const { sent } = openEvents({
    [EVENTS]: [page([flex]), ok(kickoff, 201), page([flex, kickoff])],
  });
  vi.mocked(uploadEventImage).mockResolvedValueOnce({
    ...image,
    id: 'image-2',
    file_name: 'kickoff.png',
  });
  await screen.findByText('MLS NEXT Flex');
  await user.click(screen.getByRole('button', { name: 'Add event' }));
  const drawer = screen.getByRole('dialog', { name: 'Add event' });
  const field = (name: string) => within(drawer).getByLabelText(name);
  expect(field('Coming soon')).toBeChecked();

  await user.type(field('Event name *'), 'ECNL Spring Kickoff');
  const league = field('League *');
  await user.click(league);
  expect(
    (await within(drawer).findAllByRole('option')).map(
      (option) => option.textContent,
    ),
  ).toEqual(['MLS NEXT', 'ECNL Boys', 'ECNL Girls']);
  await user.click(within(drawer).getByRole('option', { name: 'ECNL Girls' }));
  expect(league).toHaveTextContent('ECNL Girls');
  expect(within(drawer).queryByRole('listbox')).not.toBeInTheDocument();

  fireEvent.change(field('Start date *'), { target: { value: '2027-02-13' } });
  fireEvent.change(field('End date *'), { target: { value: '2027-02-15' } });
  await user.type(field('Location *'), 'Orlando, FL');
  await user.upload(field('Event image *'), photo());
  expect(await within(drawer).findByText('kickoff.png')).toBeVisible();
  expect(within(drawer).getByText('1200 × 800 · 640 KB')).toBeVisible();
  await user.click(within(drawer).getByRole('button', { name: 'Add event' }));

  expect(await screen.findByText('ECNL Spring Kickoff added')).toBeVisible();
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  await expect(sent(EVENTS, 'POST')[0]!.json()).resolves.toEqual({
    name: 'ECNL Spring Kickoff',
    league_id: 'ecnl_girls',
    starts_on: '2027-02-13',
    ends_on: '2027-02-15',
    location: 'Orlando, FL',
    image_id: 'image-2',
    booking_status: 'coming_soon',
  });
});

it('picks a league with the keyboard, and Escape closes only the list', async () => {
  const user = userEvent.setup();
  openEvents();
  await user.click(await screen.findByRole('button', { name: 'Add event' }));
  const league = screen.getByLabelText('League *');
  await user.click(league);
  await screen.findAllByRole('option');
  await user.keyboard('e');
  await user.keyboard('{Escape}');
  expect(screen.queryByRole('listbox')).not.toBeInTheDocument();
  expect(screen.getByRole('dialog', { name: 'Add event' })).toBeVisible();
  expect(league).toHaveTextContent('Select league');

  await user.keyboard('{ArrowDown}{ArrowDown}{Enter}');
  expect(league).toHaveTextContent('ECNL Boys');
  expect(league).toHaveFocus();
});

it('shows what is missing under each field and goes to the first one', async () => {
  openEvents({
    [EVENTS]: [
      page([flex]),
      refused({
        name: ['Add the event name.'],
        league_id: ['Choose a league.'],
        image_id: ['Upload an event image.'],
      }),
    ],
  });
  await userEvent.click(
    await screen.findByRole('button', { name: 'Add event' }),
  );
  const drawer = screen.getByRole('dialog', { name: 'Add event' });
  await userEvent.click(
    within(drawer).getByRole('button', { name: 'Add event' }),
  );
  const name = within(drawer).getByLabelText('Event name *');
  await waitFor(() =>
    expect(name).toHaveAccessibleDescription('Add the event name.'),
  );
  expect(name).toHaveFocus();
  expect(within(drawer).getByText('Choose a league.')).toBeVisible();
  expect(within(drawer).getByText('Upload an event image.')).toBeVisible();
});

it('refuses an image over 5 MB without sending it', async () => {
  const { sent } = openEvents();
  await userEvent.click(
    await screen.findByRole('button', { name: 'Add event' }),
  );
  await userEvent.upload(
    screen.getByLabelText('Event image *'),
    photo(5 * 1024 * 1024 + 1),
  );
  expect(await screen.findByText('Images can be up to 5 MB.')).toBeVisible();
  expect(sent(IMAGES, 'POST')).toHaveLength(0);
});

it('saves only what changed (19c)', async () => {
  const user = userEvent.setup();
  const { sent } = openEvents({
    [`${EVENTS}/event-1`]: [ok({ ...flex, location: 'Reston, VA' })],
    [EVENTS]: [page([flex]), page([flex])],
  });
  const menu = await openMenu('MLS NEXT Flex');
  await user.click(within(menu).getByRole('menuitem', { name: 'Edit event' }));

  const drawer = screen.getByRole('dialog', { name: 'Edit event' });
  expect(within(drawer).getByLabelText('Event name *')).toHaveValue(
    'MLS NEXT Flex',
  );
  expect(within(drawer).getByLabelText('League *')).toHaveTextContent(
    'MLS NEXT',
  );
  expect(within(drawer).getByLabelText('Start date *')).toHaveValue(
    '2026-10-24',
  );
  expect(within(drawer).getByLabelText('Accepting')).toBeChecked();
  expect(within(drawer).getByText('mls-next-flex.jpg')).toBeVisible();

  const location = within(drawer).getByLabelText('Location *');
  await user.clear(location);
  await user.type(location, 'Reston, VA');
  await user.click(
    within(drawer).getByRole('button', { name: 'Save changes' }),
  );
  expect(await screen.findByText('MLS NEXT Flex updated')).toBeVisible();
  await expect(sent(`${EVENTS}/event-1`, 'PATCH')[0]!.json()).resolves.toEqual({
    location: 'Reston, VA',
  });
});

it('shows the events a search links to', async () => {
  const { router, sent } = openEvents(
    { [EVENTS]: [page([flex]), page([flex, kickoff])] },
    '/events?search=MLS+NEXT+Flex',
  );
  expect(
    await screen.findByRole('heading', { name: 'Results for “MLS NEXT Flex”' }),
  ).toBeVisible();
  expect(new URL(sent(EVENTS, 'GET')[0]!.url).searchParams.get('search')).toBe(
    'MLS NEXT Flex',
  );
  await userEvent.click(screen.getByRole('button', { name: 'Clear search' }));
  expect(await screen.findByText('ECNL Spring Kickoff')).toBeVisible();
  expect(router.state.location.search).toBe('');
});

it('has pages when there are more than ten events', async () => {
  const { router } = openEvents({
    [EVENTS]: [page([flex], 12), page([classic], 12)],
  });
  expect(await screen.findByText('Showing 1–10 of 12 events')).toBeVisible();
  await userEvent.click(screen.getByRole('button', { name: 'Page 2' }));
  expect(await screen.findByText('ECNL Fall Classic')).toBeVisible();
  expect(router.state.location.search).toBe('?page=2');
});
