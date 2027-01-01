import type { ReactNode, TableHTMLAttributes } from 'react';
import type { UseQueryResult } from '@tanstack/react-query';
import { Link } from 'react-router';
import {
  BOOKING_TABS,
  type BookingCounts,
  type BookingRow,
  type BookingTab,
  largeGroupsOf,
} from '@/api/bookings';
import { BookingMenu } from '@/components/booking-menu';
import { FilterChips } from '@/components/filter-chips';
import { FlagPill, LargeGroupPill, StatusPill } from '@/components/pill';
import { QueryMessage } from '@/components/query-message';
import { cn } from '@/lib/cn';
import { count, money, timeAgo } from '@/lib/format';
import { usePhone } from '@/lib/use-phone';

/** "All (23)", "Pending review (4)", … The numbers appear once they are loaded. */
export function BookingTabs({
  tabs,
  active,
  counts,
  onChange,
}: {
  /** Which tabs to show. Left out: all of them. */
  tabs?: BookingTab[];
  active: BookingTab;
  counts?: BookingCounts;
  onChange: (tab: BookingTab) => void;
}) {
  return (
    <FilterChips
      label="Filter requests"
      options={BOOKING_TABS.filter(
        ({ value }) => !tabs || tabs.includes(value),
      ).map(({ value, label }) => ({
        value,
        label: counts ? `${label} (${counts[value]})` : label,
      }))}
      active={active}
      onChange={onChange}
      phoneTabs
    />
  );
}

// Figma's column widths. The first one includes the table's 16px padding.
const columns = [
  { label: 'Request', width: 143 },
  { label: 'Customer', width: 200 },
  { label: 'Event · service', width: 220 },
  { label: 'Players · matches', width: 200 },
  { label: 'Total · deposit', width: 132 },
  { label: 'Status', width: 147 },
];

/** Figma "Table card": the requests with their ⋯ menu. */
export function BookingTable({
  query,
}: {
  query: UseQueryResult<{ results: BookingRow[] }>;
}) {
  const phone = usePhone();
  const rows = query.data?.results ?? [];
  if (phone) return <PhoneBookingTable query={query} />;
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
            <Row key={row.id} row={row} />
          ))}
        </tbody>
      </table>
      {rows.length === 0 && (
        <QueryMessage query={query} empty="No requests here." />
      )}
    </div>
  );
}

function Row({ row }: { row: BookingRow }) {
  const who =
    row.coverage === 'whole_team'
      ? 'Whole team'
      : count(row.player_count ?? 0, 'player');
  return (
    <tr className="relative border-t border-line [--card-columns:1fr_1fr] hover:bg-canvas/50">
      <td className="py-3 pl-4">
        {/* The link covers the whole row; the ⋯ button sits above it. */}
        <Link
          to={`/booking-requests/${row.id}`}
          className="block text-sm leading-[1.45] font-semibold after:absolute after:inset-0 focus-visible:outline-none focus-visible:after:outline-2 focus-visible:after:-outline-offset-2 focus-visible:after:outline-ink"
        >
          {row.request_number}
        </Link>
        <Sub>{timeAgo(row.created_at)}</Sub>
      </td>
      <td className="py-3 pr-2 max-md:col-span-2">
        <Main>{row.customer_name}</Main>
        <Sub className="truncate">{row.customer_email}</Sub>
      </td>
      <td className="py-3 pr-2 max-md:col-span-2">
        <Main>{row.event_name}</Main>
        <Sub>{row.service_label}</Sub>
      </td>
      <td className="py-3 pr-2 text-sm leading-[1.45] font-medium">
        {`${who} · ${count(row.match_count, 'match', 'matches')}`}
      </td>
      <td className="py-3 pr-2">
        <Main>{money(row.total_cents)}</Main>
        <Sub>{`Deposit ${money(row.deposit_cents)}`}</Sub>
      </td>
      <td className="py-3 max-md:col-span-2">
        <div className="flex flex-col items-start gap-1 max-md:flex-row max-md:flex-wrap max-md:items-center">
          <StatusPill status={row.status} />
          {row.flags.map((flag) => (
            <FlagPill key={`${flag.kind}-${flag.request_id}`} flag={flag} />
          ))}
          {largeGroupsOf(row).length > 0 && <LargeGroupPill />}
        </div>
      </td>
      <td className="py-3 pr-4 max-md:col-start-2 max-md:row-start-1">
        <div className="flex justify-end">
          <BookingMenu booking={row} />
        </div>
      </td>
    </tr>
  );
}

/**
 * A phone's table (Figma 02 – Mobile): Request with the customer, Event · service, and Status with
 * the ⋯ button, across the whole card. The row of an open menu turns grey (Figma 03).
 */
function PhoneBookingTable({
  query,
}: {
  query: UseQueryResult<{ results: BookingRow[] }>;
}) {
  const rows = query.data?.results ?? [];
  return (
    <div>
      <PhoneTable
        aria-busy={query.isPlaceholderData || undefined}
        className={cn(
          'transition-opacity',
          query.isPlaceholderData && 'opacity-60',
        )}
        columns={[
          { label: 'Request', width: 112 },
          { label: 'Event · service', width: 110 },
          { label: 'Status' },
        ]}
      >
        {rows.map((row) => (
          <PhoneRow key={row.id}>
            <PhoneCell>
              <Link
                to={`/booking-requests/${row.id}`}
                className="block truncate text-sm leading-5 font-semibold after:absolute after:inset-0 focus-visible:outline-none focus-visible:after:outline-2 focus-visible:after:-outline-offset-2 focus-visible:after:outline-ink"
              >
                {row.request_number}
              </Link>
              <PhoneSub>{row.customer_name}</PhoneSub>
            </PhoneCell>
            <PhoneCell>
              <p className="truncate text-sm leading-5 font-semibold">
                {row.event_name}
              </p>
              <PhoneSub>{row.service_label}</PhoneSub>
            </PhoneCell>
            <PhoneCell>
              <div className="flex items-center justify-between gap-2">
                <div className="flex min-w-0 flex-col items-start gap-1.5">
                  <StatusPill status={row.status} />
                  {row.flags.map((flag) => (
                    <FlagPill
                      key={`${flag.kind}-${flag.request_id}`}
                      flag={flag}
                      plain
                    />
                  ))}
                  {largeGroupsOf(row).length > 0 && <LargeGroupPill plain />}
                </div>
                <BookingMenu booking={row} />
              </div>
            </PhoneCell>
          </PhoneRow>
        ))}
      </PhoneTable>
      {rows.length === 0 && (
        <QueryMessage query={query} empty="No requests here." />
      )}
    </div>
  );
}

/**
 * The phone tables of Figma 01 and 02 – Mobile: a grey header of 40px, lines between the columns,
 * 12px inside each cell. The columns have the widths given; one without a width takes the rest.
 */
export function PhoneTable({
  columns,
  className,
  children,
  ...props
}: {
  columns: { label: string; width?: number }[];
  className?: string;
  children: ReactNode;
} & Omit<TableHTMLAttributes<HTMLTableElement>, 'className' | 'children'>) {
  return (
    <table {...props} className={cn('w-full table-fixed text-left', className)}>
      <colgroup>
        {columns.map((column) => (
          <col
            key={column.label}
            style={column.width ? { width: column.width } : undefined}
          />
        ))}
      </colgroup>
      <thead className="h-10 bg-canvas text-xs leading-4 text-body">
        <tr>
          {columns.map((column) => (
            <th
              key={column.label}
              className="border-l border-line px-3 font-medium first:border-l-0"
            >
              {column.label}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>{children}</tbody>
    </table>
  );
}

export function PhoneRow({ children }: { children: ReactNode }) {
  return (
    <tr className="relative border-t border-line has-[[aria-expanded=true]]:bg-canvas">
      {children}
    </tr>
  );
}

export function PhoneCell({ children }: { children: ReactNode }) {
  return (
    <td className="border-l border-line px-3 py-3 align-middle first:border-l-0">
      {children}
    </td>
  );
}

/** The grey line under a cell's first line. */
export function PhoneSub({ children }: { children: ReactNode }) {
  return <p className="truncate text-xs leading-4 text-muted">{children}</p>;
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
