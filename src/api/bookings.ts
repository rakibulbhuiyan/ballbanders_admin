import { keepPreviousData, queryOptions } from '@tanstack/react-query';
import { api } from './client';
import { unwrap } from './errors';
import type { paths } from './schema';

type Ok<Path extends keyof paths> = paths[Path] extends {
  get: { responses: { 200: { content: { 'application/json': infer Body } } } };
}
  ? Body
  : never;

export type BookingRow = Ok<'/admin/booking-requests'>['results'][number];
export type BookingDetail = Ok<'/admin/booking-requests/{id}'>;
export type BookingMatch = BookingDetail['matches'][number];
/** Approved without some of its matches (Figma 05b). */
export const isPartlyApproved = (booking: BookingDetail) =>
  booking.matches.some((match) => match.unavailable !== null);
export type BookingStatus = BookingRow['status'];
export type BookingAction = BookingRow['actions'][number];
export type BookingCounts = Ok<'/admin/booking-requests/counts'>;
export type PaymentToCollect =
  Ok<'/admin/payments/to-collect'>['results'][number];
type ScheduleMatch = Ok<'/admin/schedule/matches'>['results'][number];
/** Another match that clashes with one of this request, or is the same match. */
export type Overlap = ScheduleMatch['overlaps'][number] & {
  /** Not known when the other match is at another event. */
  customerName?: string;
  statusLabel?: string;
};
/** By match id. A match without overlaps has an empty list. */
export type Overlaps = Record<string, Overlap[]>;
export type UpcomingMatch = Ok<'/admin/matches/upcoming'>['results'][number];

/** The tabs, in the order of Figma 02. The dashboard shows some of them. */
export const BOOKING_TABS = [
  { value: 'all', label: 'All' },
  { value: 'pending_review', label: 'Pending review' },
  { value: 'approved', label: 'Approved' },
  { value: 'confirmed', label: 'Confirmed' },
  { value: 'delivered', label: 'Delivered' },
  { value: 'unavailable', label: 'Unavailable' },
  { value: 'expired', label: 'Expired' },
  { value: 'conflicts', label: 'Conflicts' },
] as const;
export type BookingTab = (typeof BOOKING_TABS)[number]['value'];

function tabFilter(tab: BookingTab) {
  if (tab === 'all') return {};
  return tab === 'conflicts'
    ? { has_conflict: 'true' as const }
    : { status: tab };
}

/** The request's `flags` only say which request it overlaps. The schedule says which match. */
async function findOverlaps(id: string, eventId: string): Promise<Overlaps> {
  const matches: ScheduleMatch[] = [];
  for (let page = 1, more = true; more; page += 1) {
    // One after the other: each page says whether there is a next one.
    // oxlint-disable-next-line no-await-in-loop
    const result = await unwrap(
      api.GET('/admin/schedule/matches', {
        params: { query: { event_id: eventId, page, page_size: 100 } },
      }),
    );
    matches.push(...result.results);
    more = result.next !== null;
  }
  const byId = new Map(matches.map((match) => [match.id, match]));
  return Object.fromEntries(
    matches
      .filter((match) => match.booking_request.id === id)
      .map((match) => [
        match.id,
        match.overlaps.map((overlap) => {
          const other = byId.get(overlap.match_id);
          return {
            ...overlap,
            customerName: other?.booking_request.customer_name,
            statusLabel: other?.status_label,
          };
        }),
      ]),
  );
}

/**
 * Every query here starts with this key: an action on one request can change the list, the tab
 * counts, the stat cards, the payments and the matches, so they are all reloaded together.
 */
export const bookingsKey = ['bookings'] as const;

export const bookingQueries = {
  list: (query: { tab: BookingTab; page: number; pageSize: number }) =>
    queryOptions({
      queryKey: [...bookingsKey, 'list', query],
      queryFn: () =>
        unwrap(
          api.GET('/admin/booking-requests', {
            params: {
              query: {
                ...tabFilter(query.tab),
                page: query.page,
                page_size: query.pageSize,
              },
            },
          }),
        ),
      // Keeps the table in place while the next tab or page loads.
      placeholderData: keepPreviousData,
    }),
  detail: (id: string) =>
    queryOptions({
      queryKey: [...bookingsKey, 'detail', id],
      queryFn: () =>
        unwrap(
          api.GET('/admin/booking-requests/{id}', { params: { path: { id } } }),
        ),
    }),
  overlaps: (id: string, eventId: string) =>
    queryOptions({
      queryKey: [...bookingsKey, 'overlaps', id, eventId],
      queryFn: () => findOverlaps(id, eventId),
    }),
  /** The published prices: the group rates and how long a customer has to pay. */
  pricing: () =>
    queryOptions({
      queryKey: ['pricing'],
      queryFn: () => unwrap(api.GET('/admin/pricing')),
    }),
  counts: () =>
    queryOptions({
      queryKey: [...bookingsKey, 'counts'],
      queryFn: () => unwrap(api.GET('/admin/booking-requests/counts')),
    }),
  summary: () =>
    queryOptions({
      queryKey: [...bookingsKey, 'summary'],
      queryFn: () => unwrap(api.GET('/admin/dashboard/summary')),
    }),
  toCollect: () =>
    queryOptions({
      queryKey: [...bookingsKey, 'to-collect'],
      queryFn: () =>
        unwrap(
          api.GET('/admin/payments/to-collect', {
            params: { query: { page_size: 5 } },
          }),
        ),
    }),
  upcoming: () =>
    queryOptions({
      queryKey: [...bookingsKey, 'upcoming'],
      queryFn: () =>
        unwrap(
          api.GET('/admin/matches/upcoming', {
            params: { query: { page_size: 3 } },
          }),
        ),
    }),
};

const byId = (id: string) => ({ params: { path: { id } } });

export type Unavailability =
  paths['/admin/booking-requests/{id}/mark-unavailable']['post']['requestBody']['content']['application/json'];

/** The ⋯ actions that are one call. Each answers with the toast message. */
export const bookingActions = {
  /** Without matchIds, every match. The matches left out become unavailable. */
  approve: (id: string, matchIds?: string[]) =>
    unwrap(
      api.POST('/admin/booking-requests/{id}/approve', {
        ...byId(id),
        body: matchIds && { match_ids: matchIds },
      }),
    ),
  resend_deposit_link: (id: string) =>
    unwrap(
      api.POST('/admin/booking-requests/{id}/deposit-link/resend', byId(id)),
    ),
  // No body: the same kind of link (payment link or invoice) as the one that is out.
  resend_balance_link: (id: string) =>
    unwrap(
      api.POST('/admin/booking-requests/{id}/balance-link/send', byId(id)),
    ),
};
export type DirectAction = keyof typeof bookingActions;

/** The customer gets the reason and the note by email. */
export const markUnavailable = (id: string, body: Unavailability) =>
  unwrap(
    api.POST('/admin/booking-requests/{id}/mark-unavailable', {
      ...byId(id),
      body,
    }),
  );

export type StripeCheck =
  paths['/admin/booking-requests/{id}/stripe-check']['post']['responses'][200]['content']['application/json'];
export type DepositPayment =
  paths['/admin/booking-requests/{id}/confirm-deposit']['post']['requestBody']['content']['application/json'];

/** Looks the payment up in Stripe. Saves nothing. */
export const checkDeposit = (id: string, reference: string) =>
  unwrap(
    api.POST('/admin/booking-requests/{id}/stripe-check', {
      ...byId(id),
      body: { kind: 'deposit', reference },
    }),
  );

/** The booking becomes confirmed and the customer gets the match schedule by email. */
export const confirmDeposit = (id: string, body: DepositPayment) =>
  unwrap(
    api.POST('/admin/booking-requests/{id}/confirm-deposit', {
      ...byId(id),
      body,
    }),
  );

export const addNote = (id: string, body: string) =>
  unwrap(
    api.POST('/admin/booking-requests/{id}/notes', {
      ...byId(id),
      body: { body },
    }),
  );

/** Downloads the tab as a CSV. Returns the file name and the number of requests in it. */
export async function exportBookings(tab: BookingTab) {
  const result = await api.GET('/admin/booking-requests/export.csv', {
    params: { query: tabFilter(tab) },
    parseAs: 'blob',
  });
  const blob = (await unwrap<unknown>(Promise.resolve(result))) as Blob;
  const { headers } = result.response;
  const disposition = headers.get('Content-Disposition') ?? '';
  const name = /filename="?([^";]+)"?/.exec(disposition)?.[1] ?? 'bookings.csv';

  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = name;
  link.click();
  // Later, not now: some browsers start the download after this function returns.
  setTimeout(() => URL.revokeObjectURL(url), 10_000);

  return { name, count: Number(headers.get('X-Row-Count') ?? 0) };
}
