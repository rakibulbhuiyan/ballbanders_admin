import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import type { Pricing, PricingCheck, PricingDraft } from '@/api/pricing';
import { session } from '@/api/session';
import { renderApp, serveApi } from './helpers';

const item = (price_cents: number) => ({ price_cents, show_on_website: true });
/** The launch prices, as in Figma 21. */
const published: Pricing = {
  version: 4,
  published_at: null,
  published_by: null,
  individual_services: {
    player_highlights: item(22000),
    raw_footage: item(15000),
    highlight_raw: item(30000),
    instagram_carousel: item(25000),
  },
  group_rates: {
    one_player_cents: 22000,
    two_players_cents: 20000,
    three_players_cents: 19000,
    four_plus_players_cents: 17500,
  },
  group_rate_examples: {
    one_player: '1 × $220 = $220',
    two_players: '2 × $200 = $400',
    three_players: '3 × $190 = $570',
    four_plus_players: '4 × $175 = $700',
  },
  team_and_add_ons: {
    team_coverage: item(65000),
    instagram_publication: item(15000),
    instagram_carousel_addon: item(13000),
    video_format: { show_on_website: true },
  },
  deposits: {
    player_services_cents: 5000,
    team_coverage_cents: 15000,
    payment_window_hours: 48,
  },
  conflict_check: {
    busy_minutes: { U13: 90, U14: 90, U15: 90, U16: 90, U17: 90, 'U18/19': 90 },
    travel_minutes: 30,
  },
};
const changed: PricingCheck = {
  valid: true,
  has_changes: true,
  changes: [],
  change_summary: '1 unsaved change',
  change_detail: 'Raw Footage · $150 → $160',
  errors: [],
  error_summary: null,
  error_detail: null,
};
const wrong: PricingCheck = {
  ...changed,
  valid: false,
  change_detail: '3 players · $190 → $210',
  errors: [
    {
      field: 'group_rates.three_players_cents',
      message:
        'The price per player for 3 players must be lower than the price per player for 2 players.',
      hint: 'Max $199',
    },
  ],
  error_summary: '1 price needs fixing',
  error_detail:
    'The price per player for 3 players must be lower than the price per player for 2 players.',
};

const refuse = (status: number, code: string, message: string) =>
  Response.json({ code, message, details: {} }, { status });

function serve(extra: Record<string, (body: unknown) => unknown> = {}) {
  return serveApi({
    'GET /admin/auth/me': () => ({ id: '1', name: 'Rakib', email: 'a@b.c' }),
    'GET /admin/notifications/unread-count': () => ({ unread_count: 0 }),
    'GET /admin/pricing': () => published,
    'POST /admin/pricing/check': () => changed,
    ...extra,
  });
}
const sent = (calls: ReturnType<typeof serve>, path: 'check' | 'publish') =>
  calls
    .filter(({ name }) => name === `POST /admin/pricing/${path}`)
    .map(({ body }) => body as PricingDraft);

const open = async () => {
  renderApp('/pricing');
  await screen.findByRole('region', { name: 'Individual services' });
};
const type = (label: string, value: string) =>
  fireEvent.change(screen.getByLabelText(label), { target: { value } });
const bar = () => screen.findByRole('region', { name: 'Unsaved changes' });
/** Save & publish in the bar. */
const save = () =>
  within(screen.getByRole('region', { name: 'Unsaved changes' })).getByRole(
    'button',
    { name: 'Save & publish' },
  );
/** The one beside the title (Figma 21). */
const topSave = () =>
  screen.getAllByRole('button', { name: 'Save & publish' })[0]!;
/** The box around a field: green once changed, red when wrong. */
const box = (label: string) => screen.getByLabelText(label).parentElement;

beforeEach(() => {
  localStorage.clear();
  session.save({ access_token: 'a', refresh_token: 'r' });
});
afterEach(() => vi.unstubAllGlobals());

it('shows the published prices and rules (21)', async () => {
  const calls = serve();
  await open();
  const shown = (label: string) =>
    (screen.getByLabelText(label) as HTMLInputElement).value;
  expect(shown('Player Highlights price')).toBe('220');
  expect(shown('1 player rate')).toBe('220');
  expect(shown('4 or more players rate')).toBe('175');
  expect(screen.getByText('3 × $190 = $570')).toBeVisible();
  expect(shown('Team Coverage price')).toBe('650');
  expect(shown('Team Coverage deposit')).toBe('150');
  expect(shown('Payment window')).toBe('48');
  expect(shown('U18/19 busy time')).toBe('90');
  expect(shown('Travel between fields')).toBe('30');
  expect(
    within(screen.getByRole('row', { name: /Video format/ })).getByText(
      'Included',
    ),
  ).toBeVisible();
  expect(screen.getAllByRole('switch')).toHaveLength(8);
  // Nothing to save, and nothing to check.
  expect(
    screen.queryByRole('region', { name: 'Unsaved changes' }),
  ).not.toBeInTheDocument();
  expect(sent(calls, 'check')).toEqual([]);
  expect(topSave()).toBeDisabled();
  expect(
    screen.queryByRole('button', { name: 'Cancel' }),
  ).not.toBeInTheDocument();
});

it('shows the change, and publishes the whole screen (21a, 21b)', async () => {
  const message = 'Prices published · the booking page is updated';
  const calls = serve({
    'POST /admin/pricing/publish': () => ({
      message,
      pricing: {
        ...published,
        version: 5,
        individual_services: {
          ...published.individual_services,
          raw_footage: item(16000),
        },
      },
    }),
  });
  await open();
  type('Raw Footage price', '$160');
  expect(within(await bar()).getByText('Unsaved changes')).toBeVisible();
  // Not before the API has checked it.
  expect(save()).toBeDisabled();
  expect(topSave()).toBeDisabled();
  expect(await screen.findByText('1 unsaved change')).toBeVisible();
  expect(screen.getByText('Raw Footage · $150 → $160')).toBeVisible();
  expect(box('Raw Footage price')).toHaveClass('bg-green-bg');
  expect(box('Highlight + Raw price')).not.toHaveClass('bg-green-bg');

  fireEvent.blur(screen.getByLabelText('Raw Footage price'));
  expect(screen.getByLabelText('Raw Footage price')).toHaveValue('160');
  await waitFor(() => expect(save()).toBeEnabled());
  // Cancel and Save & publish beside the title too (21a).
  expect(topSave()).toBeEnabled();
  expect(screen.getAllByRole('button', { name: 'Cancel' })).toHaveLength(2);
  await userEvent.click(topSave());
  expect(await screen.findByText(message)).toBeVisible();
  await waitFor(() =>
    expect(
      screen.queryByRole('region', { name: 'Unsaved changes' }),
    ).not.toBeInTheDocument(),
  );
  expect(screen.getByLabelText('Raw Footage price')).toHaveValue('160');
  expect(box('Raw Footage price')).not.toHaveClass('bg-green-bg');

  const { two_players_cents, three_players_cents, four_plus_players_cents } =
    published.group_rates;
  const draft = {
    base_version: 4,
    individual_services: {
      ...published.individual_services,
      raw_footage: item(16000),
    },
    group_rates: {
      two_players_cents,
      three_players_cents,
      four_plus_players_cents,
    },
    team_and_add_ons: published.team_and_add_ons,
    deposits: published.deposits,
    conflict_check: published.conflict_check,
  };
  // "$160" is the same price as "160": checked once.
  expect(sent(calls, 'check')).toEqual([draft]);
  expect(sent(calls, 'publish')).toEqual([draft]);
});

it('keeps the 1 player rate synced with Player Highlights (21 v3c)', async () => {
  const calls = serve();
  await open();
  expect(screen.getByLabelText('1 player rate')).toHaveAttribute('readonly');
  type('Player Highlights price', '$230');
  expect(screen.getByLabelText('1 player rate')).toHaveValue('$230');
  expect(screen.getByText('1 × $230 = $230')).toBeVisible();
  await waitFor(() => expect(sent(calls, 'check')).toHaveLength(1));
  const [draft] = sent(calls, 'check');
  expect(draft!.individual_services.player_highlights.price_cents).toBe(23000);
  expect(draft!.group_rates).not.toHaveProperty('one_player_cents');
});

it('shows what is wrong beside the field and cannot be saved (21c)', async () => {
  serve({
    'POST /admin/pricing/check': (body) =>
      (body as PricingDraft).group_rates.three_players_cents === 21000
        ? wrong
        : changed,
  });
  await open();
  const rate = screen.getByLabelText('3 players rate');
  type('3 players rate', '$210');
  expect(await screen.findByText('1 price needs fixing')).toBeVisible();
  expect(
    screen.getByText(
      'The price per player for 3 players must be lower than the price per player for 2 players.',
    ),
  ).toBeVisible();
  expect(rate).toBeInvalid();
  expect(rate).toHaveAccessibleDescription('Max $199');
  expect(box('3 players rate')).toHaveClass('bg-danger-bg');
  expect(save()).toBeDisabled();
  expect(topSave()).toBeDisabled();
  // Only the bar's Cancel (21c).
  expect(screen.getAllByRole('button', { name: 'Cancel' })).toHaveLength(1);

  type('3 players rate', '$195');
  await waitFor(() => expect(save()).toBeEnabled());
  expect(rate).not.toBeInvalid();
});

it('puts everything back with Cancel, and hides the bar when nothing is left', async () => {
  serve();
  await open();
  type('Payment window', '24');
  const shown = screen.getByRole('switch', {
    name: 'Show Highlight + Raw on the website',
  });
  await userEvent.click(shown);
  expect(shown).not.toBeChecked();
  await userEvent.click(
    within(await bar()).getByRole('button', { name: 'Cancel' }),
  );
  expect(screen.getByLabelText('Payment window')).toHaveValue('48');
  expect(
    screen.getByRole('switch', { name: 'Show Highlight + Raw on the website' }),
  ).toBeChecked();

  type('Payment window', '24');
  await bar();
  type('Payment window', '48');
  expect(
    screen.queryByRole('region', { name: 'Unsaved changes' }),
  ).not.toBeInTheDocument();
});

it('sends an empty field as too low, never as a price or a time', async () => {
  const calls = serve();
  await open();
  type('Travel between fields', '');
  type('U15 busy time', '1h 40');
  type('Raw Footage price', 'free');
  expect(screen.getByLabelText('U15 busy time')).toHaveValue('140');
  await waitFor(() => expect(sent(calls, 'check')).toHaveLength(1));
  const [draft] = sent(calls, 'check');
  expect(draft!.conflict_check.travel_minutes).toBe(-1);
  expect(draft!.conflict_check.busy_minutes.U15).toBe(140);
  expect(draft!.individual_services.raw_footage.price_cents).toBe(0);
});

it('asks to reload when someone else has published', async () => {
  const message =
    'Prices were published by someone else after you opened this page. Reload to see them, then make your changes again.';
  let live = published;
  serve({
    'GET /admin/pricing': () => live,
    'POST /admin/pricing/publish': () => {
      live = {
        ...published,
        version: 5,
        deposits: { ...published.deposits, team_coverage_cents: 20000 },
      };
      return refuse(409, 'pricing_out_of_date', message);
    },
  });
  await open();
  type('Raw Footage price', '$160');
  await waitFor(() => expect(save()).toBeEnabled());
  await userEvent.click(save());
  expect(await screen.findByText(message)).toBeVisible();
  // What was typed stays until the admin reloads.
  expect(screen.getByLabelText('Raw Footage price')).toHaveValue('$160');
  expect(
    within(await bar()).queryByRole('button', { name: 'Save & publish' }),
  ).not.toBeInTheDocument();
  expect(topSave()).toBeDisabled();

  await userEvent.click(screen.getByRole('button', { name: 'Reload prices' }));
  await waitFor(() =>
    expect(screen.getByLabelText('Team Coverage deposit')).toHaveValue('200'),
  );
  expect(screen.getByLabelText('Raw Footage price')).toHaveValue('150');
});

it('can try again when the check fails', async () => {
  let isDown = true;
  serve({
    'POST /admin/pricing/check': () =>
      isDown ? refuse(500, 'internal_error', 'Something went wrong.') : changed,
  });
  await open();
  type('Raw Footage price', '$160');
  expect(await screen.findByText('Something went wrong.')).toBeVisible();
  isDown = false;
  await userEvent.click(screen.getByRole('button', { name: 'Try again' }));
  expect(await screen.findByText('1 unsaved change')).toBeVisible();
  expect(save()).toBeEnabled();
});
