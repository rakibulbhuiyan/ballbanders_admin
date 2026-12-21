import { keepPreviousData, queryOptions } from '@tanstack/react-query';
import { bookingsKey } from './bookings';
import { api } from './client';
import { unwrap } from './errors';
import type { paths } from './schema';

type Ok<Path extends keyof paths> = paths[Path] extends {
  get: { responses: { 200: { content: { 'application/json': infer Body } } } };
}
  ? Body
  : never;

export type PaymentRow = Ok<'/admin/payments'>['results'][number];
export type PaymentStatus = PaymentRow['status'];
export type PaymentCounts = Ok<'/admin/payments/counts'>;

/** The tabs of Figma 20. All is the four others together. */
export const PAYMENT_TABS = [
  { value: 'all', label: 'All' },
  { value: 'deposit_due', label: 'Deposit due' },
  { value: 'balance_due', label: 'Balance due' },
  { value: 'link_sent', label: 'Link sent' },
  { value: 'paid_in_full', label: 'Paid in full' },
] as const;
export type PaymentTab = (typeof PAYMENT_TABS)[number]['value'];

// Under bookingsKey: an action on a request changes its payment too.
export const paymentQueries = {
  list: (query: {
    tab: PaymentTab;
    page: number;
    pageSize: number;
    search?: string;
  }) =>
    queryOptions({
      queryKey: [...bookingsKey, 'payments', query],
      queryFn: () =>
        unwrap(
          api.GET('/admin/payments', {
            params: {
              query: {
                status: query.tab === 'all' ? undefined : query.tab,
                search: query.search || undefined,
                page: query.page,
                page_size: query.pageSize,
              },
            },
          }),
        ),
      // Keeps the table in place while the next tab or page loads.
      placeholderData: keepPreviousData,
    }),
  /** The numbers on the tabs. With a search: of the payments it finds. */
  counts: (search = '') =>
    queryOptions({
      queryKey: [...bookingsKey, 'payment-counts', search],
      queryFn: () =>
        unwrap(
          api.GET('/admin/payments/counts', {
            params: { query: { search: search || undefined } },
          }),
        ),
    }),
  /** The four counters. */
  summary: () =>
    queryOptions({
      queryKey: [...bookingsKey, 'payment-summary'],
      queryFn: () => unwrap(api.GET('/admin/payments/summary')),
    }),
};
