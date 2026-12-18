import type { ReactNode } from 'react';
import type { UseQueryResult } from '@tanstack/react-query';
import { Link } from 'react-router';
import {
  BOOKING_TABS,
  type BookingCounts,
  type BookingRow,
  type BookingTab,
} from '@/api/bookings';
import { BookingMenu } from '@/components/booking-menu';
import { FlagPill, StatusPill } from '@/components/pill';
import { QueryMessage } from '@/components/query-message';
import { cn } from '@/lib/cn';
import { count, money, timeAgo } from '@/lib/format';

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
    <fieldset aria-label="Filter requests" className="flex flex-wrap gap-2">
      {BOOKING_TABS.filter((tab) => !tabs || tabs.includes(tab.value)).map(
        (tab) => (
          <button
            key={tab.value}
            type="button"
            aria-pressed={tab.value === active}
            onClick={() => onChange(tab.value)}
            className={cn(
              'h-8 cursor-pointer rounded-full border px-[11px] text-[13px] leading-[1.4] font-medium whitespace-nowrap focus-visible:outline-2 focus-visible:outline-ink',
              tab.value === active
                ? 'border-lime bg-lime text-ink'
                : 'border-line text-body hover:bg-canvas',
            )}
          >
            {counts ? `${tab.label} (${counts[tab.value]})` : tab.label}
          </button>
        ),
      )}
    </fieldset>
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
  const rows = query.data?.results ?? [];
  return (
    <div className="overflow-x-auto rounded-xl border border-line">
      <table
        aria-busy={query.isPlaceholderData || undefined}
        className={cn(
          'w-full min-w-[1106px] table-fixed text-left transition-opacity',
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
    <tr className="relative border-t border-line hover:bg-canvas/50">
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
      <td className="py-3 pr-2">
        <Main>{row.customer_name}</Main>
        <Sub className="truncate">{row.customer_email}</Sub>
      </td>
      <td className="py-3 pr-2">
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
      <td className="py-3">
        <div className="flex flex-col items-start gap-1">
          <StatusPill status={row.status} />
          {row.flags.map((flag) => (
            <FlagPill key={`${flag.kind}-${flag.request_id}`} flag={flag} />
          ))}
        </div>
      </td>
      <td className="py-3 pr-4">
        <div className="flex justify-end">
          <BookingMenu booking={row} />
        </div>
      </td>
    </tr>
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
