import { keepPreviousData, queryOptions } from '@tanstack/react-query';
import { bookingsKey } from './bookings';
import { api } from './client';
import { ApiError, fieldErrors, unwrap } from './errors';
import type { paths } from './schema';

type Body<
  Path extends keyof paths,
  Method extends 'post' | 'patch',
> = paths[Path] extends {
  [M in Method]: {
    requestBody: { content: { 'application/json': infer Json } };
  };
}
  ? Json
  : never;

export type FormOptions =
  paths['/admin/booking-requests/form-options']['get']['responses'][200]['content']['application/json'];
export type QuoteBody = Body<'/admin/booking-requests/quote', 'post'>;
export type NewBooking = Body<'/admin/booking-requests', 'post'>;
export type BookingChanges = Body<'/admin/booking-requests/{id}', 'patch'>;
type Quote =
  paths['/admin/booking-requests/quote']['post']['responses'][200]['content']['application/json'];
export type ConflictWarning = NonNullable<Quote['conflict']>;

export const quoteKey = [...bookingsKey, 'quote'] as const;

export const bookingFormQueries = {
  /** The drop-downs. */
  options: () =>
    queryOptions({
      queryKey: [...bookingsKey, 'form-options'],
      queryFn: () => unwrap(api.GET('/admin/booking-requests/form-options')),
    }),
  /** What the form costs so far, and whether a match overlaps another booking. Saves nothing. */
  quote: (body: QuoteBody | null) =>
    queryOptions({
      queryKey: [...quoteKey, body],
      queryFn: ({ signal }) =>
        unwrap(
          api.POST('/admin/booking-requests/quote', { body: body!, signal }),
        ),
      enabled: body !== null,
      // The last price stays until the new one is there.
      placeholderData: keepPreviousData,
    }),
};

/** Both answer with the toast message. */
export const createBooking = (body: NewBooking) =>
  unwrap(api.POST('/admin/booking-requests', { body }));
export const editBooking = (id: string, body: BookingChanges) =>
  unwrap(
    api.PATCH('/admin/booking-requests/{id}', {
      params: { path: { id } },
      body,
    }),
  );

/** A copy without the empty fields: the API has a message for each field that is left out. */
export const withoutBlanks = <T>(body: T) =>
  JSON.parse(
    JSON.stringify(body, (_key, value: unknown) =>
      value === '' ? undefined : value,
    ),
  ) as T;

/** Nothing was saved: a match overlaps another booking. Null for any other error. */
export const conflictOf = (error: unknown) =>
  error instanceof ApiError && error.code === 'schedule_conflict'
    ? (error.details as unknown as ConflictWarning)
    : null;

/** The ids of the matches and players, in the order they were sent. */
export type SentIds = { matches: string[]; players: string[] };

/**
 * The API counts the matches and players of the body. This names them, because they can be added
 * and removed while the error shows: "matches.1.date" becomes "<id>.date".
 */
export function formErrors(error: unknown, sent?: SentIds) {
  return Object.fromEntries(
    Object.entries(fieldErrors(error)).map(([path, message]) => {
      const [, list, index, rest] =
        /^(matches|players)\.(\d+)(.*)$/.exec(path) ?? [];
      const id = list && sent?.[list as keyof SentIds][Number(index)];
      return [id ? `${id}${rest}` : path, message];
    }),
  );
}
