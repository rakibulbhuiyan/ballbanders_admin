import { useEffect, useEffectEvent, useState, type ReactNode } from 'react';
import { useQuery, type UseQueryResult } from '@tanstack/react-query';
import { Link, useSearchParams } from 'react-router';
import {
  PAYMENT_TABS,
  paymentQueries,
  type PaymentRow,
  type PaymentTab,
} from '@/api/payments';
import searchIcon from '@/assets/admin/icon-search.svg';
import closeIcon from '@/assets/auth/icon-close.svg';
import calendarIcon from '@/assets/admin/stat-calendar.svg';
import cardIcon from '@/assets/admin/stat-card.svg';
import checkIcon from '@/assets/admin/stat-check.svg';
import inboxIcon from '@/assets/admin/stat-inbox.svg';
import { PageHeading } from '@/components/app-shell';
import { BookingMenu } from '@/components/booking-menu';
import {
  PhoneCell,
  PhoneRow,
  PhoneSub,
  PhoneTable,
} from '@/components/booking-table';
import { FilterChips } from '@/components/filter-chips';
import { Pagination } from '@/components/pagination';
import { PaymentPill } from '@/components/pill';
import { QueryMessage } from '@/components/query-message';
import { StatCards } from '@/components/stat-cards';
import { cn } from '@/lib/cn';
import { money, shortDate } from '@/lib/format';
import { usePhone } from '@/lib/use-phone';

/** As in the design. */
const PAGE_SIZE = 6;

/** The address of a search, tab and page, without the defaults. */
function toParams(search: string, tab: PaymentTab, page: number) {
  return {
    ...(search && { search }),
    ...(tab !== 'all' && { tab }),
    ...(page > 1 && { page: String(page) }),
  };
}

/**
 * Figma 9 · Payments (20): the counters, the tabs and every booking with a payment due, sent or
 * complete. The search, tab and page are in the address, so Back and reload keep them.
 */
export function PaymentsPage() {
  const phone = usePhone();
  const [params, setParams] = useSearchParams();
  const search = params.get('search')?.trim() ?? '';
  const tab: PaymentTab =
    PAYMENT_TABS.find(({ value }) => value === params.get('tab'))?.value ??
    'all';
  const page = Math.max(1, Math.floor(Number(params.get('page'))) || 1);

  const list = useQuery(
    paymentQueries.list({ search, tab, page, pageSize: PAGE_SIZE }),
  );
  const counts = useQuery(paymentQueries.counts(search));
  const total = list.data?.count ?? 0;
  const lastPage = Math.max(1, Math.ceil(total / PAGE_SIZE));

  // The only payment on the last page has left this tab: go back to a page that exists.
  const pastTheEnd =
    list.isSuccess && !list.isPlaceholderData && page > lastPage;
  useEffect(() => {
    if (pastTheEnd)
      setParams(toParams(search, tab, lastPage), { replace: true });
  }, [pastTheEnd, search, tab, lastPage, setParams]);

  return (
    <div className="flex flex-col gap-4 max-md:gap-6">
      <PageHeading title="Payments" wide>
        {phone
          ? 'Deposits are paid through Stripe. Collect each balance after the review version and agreed revisions, before the final file.'
          : 'Deposits and balances of every booking. Stripe confirms payments by itself; record one here only when it didn’t.'}
      </PageHeading>
      <Summary />
      <section className="rounded-2xl bg-white max-md:-mx-3 max-md:overflow-hidden">
        <div className="flex min-h-[60px] flex-wrap items-center gap-3 border-b border-line px-4 py-2 max-md:min-h-0 max-md:border-b-0 max-md:px-3 max-md:pt-3 max-md:pb-3.5">
          <h2 className="min-w-0 flex-1 text-lg leading-[1.45] font-semibold wrap-anywhere">
            {search ? `Results for “${search}”` : 'All payments'}
          </h2>
          {/* A phone has no search field here (Figma 20 – Mobile), only a way out of a search. */}
          {!phone ? (
            <SearchField
              value={search}
              // Typing is one step in the history, not one per letter.
              onChange={(next) =>
                setParams(toParams(next, tab, 1), { replace: true })
              }
            />
          ) : (
            search && (
              <button
                type="button"
                onClick={() => setParams(toParams('', tab, 1))}
                className="flex h-9 shrink-0 cursor-pointer items-center gap-1.5 rounded-full bg-canvas pr-3 pl-4 text-sm font-medium focus-visible:outline-2 focus-visible:outline-ink"
              >
                Clear search
                <img src={closeIcon} alt="" width={16} height={16} />
              </button>
            )
          )}
        </div>
        <div className="flex flex-col gap-4 p-4 pb-6 max-md:gap-3 max-md:p-0">
          <FilterChips
            label="Filter payments"
            options={PAYMENT_TABS.map(({ value, label }) => ({
              value,
              label: counts.data ? `${label} (${counts.data[value]})` : label,
            }))}
            active={tab}
            onChange={(next) => setParams(toParams(search, next, 1))}
            phoneTabs
          />
          <PaymentTable
            query={list}
            empty={
              search ? `No payments match “${search}”.` : 'No payments here.'
            }
          />
          {total > 0 && (
            <Pagination
              page={Math.min(page, lastPage)}
              pageSize={PAGE_SIZE}
              total={total}
              noun="payment"
              className="max-md:-mt-3 max-md:gap-3! max-md:border-t max-md:border-line max-md:px-3 max-md:pt-6 max-md:pb-6"
              onChange={(next) => setParams(toParams(search, tab, next))}
            />
          )}
        </div>
      </section>
    </div>
  );
}

function Summary() {
  const phone = usePhone();
  const { data, isError } = useQuery(paymentQueries.summary());
  return (
    <StatCards
      isError={isError}
      phoneGrid
      className="grid-cols-2 lg:grid-cols-4"
      stats={[
        {
          label: 'Deposits due',
          // Another icon on a phone (Figma 20 – Mobile).
          icon: phone ? inboxIcon : cardIcon,
          tint: phone ? 'bg-[#3b82f614]' : 'bg-[#ea403814]',
          value: data && money(data.deposits_due_cents),
        },
        {
          label: 'Deposits paid',
          icon: checkIcon,
          tint: 'bg-purple-bg',
          value: data && money(data.deposits_paid_cents),
        },
        {
          label: 'Balances collected',
          icon: calendarIcon,
          tint: 'bg-[#eef8f3]',
          value: data && money(data.balances_collected_cents),
        },
        {
          // The Dashboard's Balances due.
          label: 'Unpaid balance',
          icon: cardIcon,
          tint: 'bg-[#ea403814]',
          value: data && money(data.unpaid_balance_cents),
        },
      ]}
    />
  );
}

/** Searches as you type, once you stop for a moment. */
function SearchField({
  value,
  onChange,
}: {
  value: string;
  onChange: (search: string) => void;
}) {
  const [text, setText] = useState(value);
  const [shown, setShown] = useState(value);
  // The address changed without typing, such as with Back.
  if (value !== shown) {
    setShown(value);
    if (value !== text.trim()) setText(value);
  }

  // The latest onChange, without starting the wait again each time the page draws.
  const search = useEffectEvent(onChange);
  useEffect(() => {
    const next = text.trim();
    if (next === value) return;
    const timer = setTimeout(() => search(next), 300);
    return () => clearTimeout(timer);
  }, [text, value]);

  return (
    <label className="relative flex h-9 w-full items-center sm:w-[280px]">
      <img
        src={searchIcon}
        alt=""
        width={16}
        height={16}
        className="pointer-events-none absolute left-3"
      />
      <input
        type="search"
        aria-label="Search payments"
        placeholder="ID, name, email or event"
        maxLength={200}
        value={text}
        onChange={(event) => setText(event.target.value)}
        className="size-full rounded-full border border-line bg-white pr-3 pl-9 text-sm outline-none placeholder:text-muted focus-visible:border-ink"
      />
    </label>
  );
}

// The first width includes the table's 16px padding.
const columns = [
  { label: 'Request', width: 128 },
  { label: 'Customer', width: 200 },
  { label: 'Event · service', width: 200 },
  { label: 'Total', width: 96 },
  { label: 'Deposit', width: 156 },
  { label: 'Balance', width: 156 },
  { label: 'Status', width: 120 },
];

function PaymentTable({
  query,
  empty,
}: {
  query: UseQueryResult<{ results: PaymentRow[] }>;
  empty: string;
}) {
  const phone = usePhone();
  const rows = query.data?.results ?? [];
  if (phone)
    return (
      <div>
        <PhoneTable
          aria-busy={query.isPlaceholderData || undefined}
          className={cn(
            'transition-opacity',
            query.isPlaceholderData && 'opacity-60',
          )}
          columns={[
            { label: 'Request', width: 100 },
            { label: 'Balance · deposit' },
            { label: 'Status', width: 138 },
          ]}
        >
          {rows.map((row) => (
            <PhonePaymentRow key={row.booking_request_id} row={row} />
          ))}
        </PhoneTable>
        {rows.length === 0 && <QueryMessage query={query} empty={empty} />}
      </div>
    );
  return (
    <div className="overflow-x-auto rounded-xl border border-line">
      <table
        aria-busy={query.isPlaceholderData || undefined}
        className={cn(
          'table-cards w-full table-fixed text-left transition-opacity md:min-w-[1106px]',
          query.isPlaceholderData && 'opacity-60',
        )}
      >
        <colgroup>
          {columns.map((column) => (
            <col key={column.label} style={{ width: column.width }} />
          ))}
          <col />
        </colgroup>
        <thead className="h-10 bg-canvas text-xs leading-[1.32] tracking-[-0.06px] text-body">
          <tr>
            {columns.map((column) => (
              <th key={column.label} className="font-medium first:pl-4">
                {column.label}
              </th>
            ))}
            <th className="pr-4 text-right font-medium">Action</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <Row key={row.booking_request_id} row={row} />
          ))}
        </tbody>
      </table>
      {rows.length === 0 && <QueryMessage query={query} empty={empty} />}
    </div>
  );
}

function Row({ row }: { row: PaymentRow }) {
  return (
    <tr className="relative border-t border-line [--card-columns:1fr_1fr] hover:bg-canvas/50">
      <td className="py-3 pl-4">
        {/* The link covers the whole row; the ⋯ button sits above it. */}
        <Link
          to={`/booking-requests/${row.booking_request_id}`}
          className="block text-sm leading-[1.45] font-semibold after:absolute after:inset-0 focus-visible:outline-none focus-visible:after:outline-2 focus-visible:after:-outline-offset-2 focus-visible:after:outline-ink"
        >
          {row.request_number}
        </Link>
        <Sub>{shortDate(row.created_at)}</Sub>
      </td>
      <td className="py-3 pr-2 max-md:col-span-2">
        <Main>{row.customer_name}</Main>
        <Sub className="truncate">{row.customer_email}</Sub>
      </td>
      <td className="py-3 pr-2 max-md:col-span-2">
        <Main>{row.event_name}</Main>
        <Sub className="truncate">{row.service_label}</Sub>
      </td>
      <td data-label="Total" className="py-3 pr-2">
        <Main>{money(row.total_cents)}</Main>
      </td>
      <td data-label="Deposit" className="py-3 pr-2">
        <Amount cents={row.deposit.amount_cents} label={row.deposit.label} />
      </td>
      <td data-label="Balance" className="py-3 pr-2">
        {/* 0 once it is paid. */}
        <Amount cents={row.balance.amount_cents} label={row.balance.label} />
      </td>
      <td className="py-3 max-md:col-span-2">
        <PaymentPill payment={row} />
      </td>
      <td className="py-3 pr-4 max-md:col-start-2 max-md:row-start-1">
        <div className="flex justify-end">
          <PaymentMenu row={row} />
        </div>
      </td>
    </tr>
  );
}

function PaymentMenu({ row }: { row: PaymentRow }) {
  return (
    <BookingMenu
      booking={{
        id: row.booking_request_id,
        request_number: row.request_number,
        customer_name: row.customer_name,
        actions: row.actions,
        deposit_link: row.deposit.link,
      }}
    />
  );
}

/** A phone's row (Figma 20 – Mobile): the balance, and under it the deposit. */
function PhonePaymentRow({ row }: { row: PaymentRow }) {
  return (
    <PhoneRow>
      <PhoneCell>
        <Link
          to={`/booking-requests/${row.booking_request_id}`}
          className="mb-0.5 block truncate text-sm leading-5 font-semibold after:absolute after:inset-0 focus-visible:outline-none focus-visible:after:outline-2 focus-visible:after:-outline-offset-2 focus-visible:after:outline-ink"
        >
          {row.request_number}
        </Link>
        <PhoneSub>{row.customer_name}</PhoneSub>
      </PhoneCell>
      <PhoneCell>
        <p className="text-sm leading-5 font-semibold">
          {money(row.balance.amount_cents)}
        </p>
        <p className="mt-0.5 text-xs leading-4 text-muted">
          {[`Deposit ${money(row.deposit.amount_cents)}`, row.deposit.label]
            .filter(Boolean)
            .join(' · ')}
        </p>
      </PhoneCell>
      <PhoneCell>
        <div className="flex items-center justify-between gap-1">
          <PaymentPill payment={row} />
          <PaymentMenu row={row} />
        </div>
      </PhoneCell>
    </PhoneRow>
  );
}

/** The amount, and under it when it is due or was paid. One block, so a phone keeps it right. */
function Amount({ cents, label }: { cents: number; label: string | null }) {
  return (
    <div className="min-w-0">
      <Main>{money(cents)}</Main>
      {label && <Sub>{label}</Sub>}
    </div>
  );
}

function Main({ children }: { children: ReactNode }) {
  return (
    <p className="truncate text-sm leading-[1.45] font-semibold">{children}</p>
  );
}

function Sub({
  className,
  children,
}: {
  className?: string;
  children: ReactNode;
}) {
  return (
    <p className={cn('mt-px text-xs leading-[1.45] text-muted', className)}>
      {children}
    </p>
  );
}
