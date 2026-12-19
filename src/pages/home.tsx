import { useState, type ReactNode } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router';
import {
  bookingQueries,
  type BookingTab,
  type PaymentToCollect,
  type UpcomingMatch,
} from '@/api/bookings';
import calendarIcon from '@/assets/admin/stat-calendar.svg';
import cardIcon from '@/assets/admin/stat-card.svg';
import checkIcon from '@/assets/admin/stat-check.svg';
import inboxIcon from '@/assets/admin/stat-inbox.svg';
import { PageHeading } from '@/components/app-shell';
import { BookingMenu } from '@/components/booking-menu';
import { BookingTable, BookingTabs } from '@/components/booking-table';
import { compactButtonClass } from '@/components/button';
import { Pill } from '@/components/pill';
import { QueryMessage } from '@/components/query-message';
import { cn } from '@/lib/cn';
import {
  count,
  dayLabel,
  greeting,
  linkExpiry,
  money,
  shortDate,
} from '@/lib/format';

/** Figma 1 · Dashboard. */
export function HomePage() {
  const [now] = useState(() => new Date());
  return (
    <div className="flex flex-col gap-6">
      <PageHeading title={greeting(now)}>
        {`${dayLabel(now, 'long')}. Here’s what needs your attention today.`}
      </PageHeading>
      <div className="flex flex-col gap-4">
        <Stats />
        <RecentRequests />
        <div className="grid gap-4 xl:grid-cols-2">
          <PaymentsToCollect />
          <UpcomingMatches />
        </div>
      </div>
    </div>
  );
}

function Stats() {
  const { data, isError } = useQuery(bookingQueries.summary());
  const stats = [
    {
      label: 'Pending review',
      icon: inboxIcon,
      tint: 'bg-[#3b82f614]',
      value: data?.pending_review_count,
    },
    {
      label: 'Approved',
      icon: checkIcon,
      tint: 'bg-purple-bg',
      value: data?.approved_count,
    },
    {
      label: 'Confirmed',
      icon: calendarIcon,
      tint: 'bg-[#eef8f3]',
      value: data?.confirmed_count,
    },
    {
      label: 'Deposits due',
      icon: cardIcon,
      tint: 'bg-[#ea403814]',
      value: data && money(data.deposits_due_cents),
    },
    {
      label: 'Balances due',
      icon: cardIcon,
      tint: 'bg-[#ea403814]',
      value: data && money(data.balances_due_cents),
    },
  ];
  return (
    <>
      {data?.stripe_connected === false && (
        <p
          role="alert"
          className="rounded-2xl bg-danger-bg px-4 py-3 text-sm text-danger"
        >
          Stripe is not connected, so customers cannot pay.{' '}
          <Link to="/settings" className="font-semibold underline">
            Open Settings
          </Link>
        </p>
      )}
      <dl className="grid grid-cols-2 gap-2 md:grid-cols-3 xl:grid-cols-5">
        {stats.map((stat) => (
          <div
            key={stat.label}
            className="flex items-center gap-4 rounded-2xl bg-white p-4 max-md:gap-3 max-md:p-3 max-md:last:col-span-2"
          >
            <span
              className={cn(
                'grid size-[46px] shrink-0 place-items-center rounded-full',
                stat.tint,
              )}
            >
              <img src={stat.icon} alt="" width={20} height={20} />
            </span>
            <div className="flex min-w-0 flex-col gap-1">
              <dt className="text-sm leading-[18px] font-medium text-body">
                {stat.label}
              </dt>
              <dd className="text-lg leading-[22px] font-semibold">
                {stat.value ?? (isError ? '–' : '…')}
              </dd>
            </div>
          </div>
        ))}
      </dl>
    </>
  );
}

/** A white card with a title and "View all". */
function Card({
  title,
  viewAll,
  headerClass,
  children,
}: {
  title: string;
  viewAll: string;
  headerClass: string;
  children: ReactNode;
}) {
  return (
    <section className="min-w-0 rounded-2xl bg-white">
      <div
        className={cn(
          'flex items-center justify-between gap-3 pl-4',
          headerClass,
        )}
      >
        <h2 className="text-lg leading-6 font-semibold">{title}</h2>
        <Link
          to={viewAll}
          aria-label={`View all: ${title}`}
          className={compactButtonClass.small}
        >
          View all
        </Link>
      </div>
      {children}
    </section>
  );
}

const recentTabs: BookingTab[] = [
  'all',
  'pending_review',
  'approved',
  'confirmed',
  'conflicts',
];

function RecentRequests() {
  const [tab, setTab] = useState<BookingTab>('all');
  const list = useQuery(bookingQueries.list({ tab, page: 1, pageSize: 4 }));
  const counts = useQuery(bookingQueries.counts());
  return (
    <Card
      title="Recent booking requests"
      viewAll="/booking-requests"
      headerClass="h-[60px] border-b border-line pr-4"
    >
      <div className="flex flex-col gap-3 p-4">
        <BookingTabs
          tabs={recentTabs}
          active={tab}
          counts={counts.data}
          onChange={setTab}
        />
        <BookingTable query={list} />
      </div>
    </Card>
  );
}

/** The line under the customer: what the payment is waiting for. */
function paymentNote({ kind, link, review_stage_label }: PaymentToCollect) {
  if (kind === 'deposit')
    return link ? linkExpiry(link.expires_at) : 'No deposit link';
  if (!link) return `${review_stage_label ?? 'Delivered'} · send balance link`;
  return link.sent_at
    ? `Balance link sent ${shortDate(link.sent_at)}`
    : 'Balance link not emailed';
}

function PaymentsToCollect() {
  const query = useQuery(bookingQueries.toCollect());
  const rows = query.data?.results ?? [];
  return (
    <Card
      title="Payments to collect"
      viewAll="/payments"
      headerClass="h-14 border-b border-line pr-3"
    >
      {rows.length === 0 && (
        <QueryMessage query={query} empty="No payments to collect." />
      )}
      <ul className="pb-4">
        {rows.map((row) => (
          <li
            key={`${row.booking_request_id}-${row.kind}`}
            className="flex items-center gap-4 border-b border-line p-4 text-xs last:border-b-0 max-md:grid max-md:grid-cols-[minmax(0,1fr)_auto] max-md:gap-y-2.5 md:gap-8"
          >
            <div className="flex min-w-0 flex-1 flex-col gap-0.5">
              <p className="truncate leading-4 font-semibold">
                {`${row.request_number} · ${row.customer_name}`}
              </p>
              <p className="truncate leading-[15px] text-muted">
                {paymentNote(row)}
              </p>
            </div>
            <div className="flex w-[72px] flex-col gap-0.5">
              <p className="leading-4 font-semibold">
                {money(row.amount_cents)}
              </p>
              <p className="leading-[15px] text-muted">
                {row.kind === 'deposit' ? 'Deposit' : 'Balance'}
              </p>
            </div>
            {row.kind === 'deposit' ? (
              <Pill tone="blue">Deposit due</Pill>
            ) : (
              <Pill tone="yellow">Balance due</Pill>
            )}
            <div className="flex max-md:col-start-2 max-md:row-start-1 max-md:justify-end">
              <BookingMenu
                booking={{
                  id: row.booking_request_id,
                  request_number: row.request_number,
                  customer_name: row.customer_name,
                  actions: row.actions,
                  deposit_link: row.kind === 'deposit' ? row.link : null,
                }}
              />
            </div>
          </li>
        ))}
      </ul>
    </Card>
  );
}

/** Short names, to fit the narrow Coverage column: "HL + RAW", "Highlight". */
function coverageLabel({ services, service_label }: UpcomingMatch) {
  const highlights = services.includes('player_highlights');
  const raw = services.includes('raw_footage');
  if (highlights && raw) return 'HL + RAW';
  if (highlights) return 'Highlight';
  if (raw) return 'Raw footage';
  return services.includes('team_coverage') ? 'Team' : service_label;
}

const matchColumns = [
  { label: 'Team · players', width: 166 },
  { label: 'Match time', width: 80 },
  { label: 'Event · field', width: 110 },
  { label: 'Request', width: 80 },
];

function UpcomingMatches() {
  const query = useQuery(bookingQueries.upcoming());
  const rows = query.data?.results ?? [];
  return (
    <Card title="Upcoming matches" viewAll="/schedule" headerClass="h-14 pr-3">
      <div className="px-4 pb-8">
        <div className="overflow-x-auto rounded-xl border border-line">
          <table className="table-cards w-full table-fixed text-left text-xs leading-[1.4] md:min-w-[526px]">
            <colgroup>
              {matchColumns.map((column) => (
                <col key={column.label} style={{ width: column.width }} />
              ))}
              <col />
            </colgroup>
            <thead className="h-10 bg-canvas text-body">
              <tr>
                {matchColumns.map((column) => (
                  <th key={column.label} className="font-medium first:pl-4">
                    {column.label}
                  </th>
                ))}
                <th className="font-medium">Coverage</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <MatchRow key={row.id} row={row} />
              ))}
            </tbody>
          </table>
          {rows.length === 0 && (
            <QueryMessage query={query} empty="No upcoming matches." />
          )}
        </div>
      </div>
    </Card>
  );
}

function MatchRow({ row }: { row: UpcomingMatch }) {
  return (
    <tr className="relative border-t border-line [--card-columns:1fr_1fr] hover:bg-canvas/50">
      <td className="py-4 pl-4 leading-[1.45] max-md:col-span-2">
        <p className="font-semibold">
          {[row.team_name, row.age_group].filter(Boolean).join(' · ')}
        </p>
        {row.opponent && (
          <p className="mt-0.5 text-muted">{`vs ${row.opponent}`}</p>
        )}
        <p className="mt-0.5 text-muted">
          {row.coverage === 'whole_team'
            ? 'Whole team'
            : count(row.player_count ?? 0, 'player')}
        </p>
      </td>
      <td className="py-4">
        <p className="font-semibold">{row.time_label}</p>
        <p className="text-muted">{row.day_label}</p>
      </td>
      <td className="py-4 pr-1">
        <p className="truncate font-semibold">{row.event_name}</p>
        <p className="truncate text-muted">{row.field}</p>
      </td>
      <td className="py-4">
        <Link
          to={`/booking-requests/${row.booking_request_id}`}
          className="block font-semibold after:absolute after:inset-0 focus-visible:outline-none focus-visible:after:outline-2 focus-visible:after:-outline-offset-2 focus-visible:after:outline-ink"
        >
          {row.request_number}
        </Link>
        <p className="whitespace-nowrap text-muted">
          {row.payment_status === 'paid_in_full'
            ? 'Paid in full'
            : 'Deposit paid'}
        </p>
      </td>
      <td className="py-4 pr-2">{coverageLabel(row)}</td>
    </tr>
  );
}
