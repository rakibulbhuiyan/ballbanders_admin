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
import { PageHeading, PhoneSearch } from '@/components/app-shell';
import { BookingMenu } from '@/components/booking-menu';
import {
  BookingTable,
  BookingTabs,
  PhoneCell,
  PhoneRow,
  PhoneSub,
  PhoneTable,
} from '@/components/booking-table';
import { compactButtonClass } from '@/components/button';
import { Pill } from '@/components/pill';
import { QueryMessage } from '@/components/query-message';
import { StatCards } from '@/components/stat-cards';
import { cn } from '@/lib/cn';
import {
  count,
  dayLabel,
  greeting,
  linkExpiry,
  money,
  shortDate,
} from '@/lib/format';
import { usePhone } from '@/lib/use-phone';

/** Figma 1 · Dashboard. */
export function HomePage() {
  const [now] = useState(() => new Date());

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-4">
        <PageHeading title={greeting(now)}>
          {`${dayLabel(now, 'long')}. Here’s what needs your attention today.`}
        </PageHeading>
        <PhoneSearch />
      </div>
      <div className="flex flex-col gap-4 max-md:gap-6">
        <Stats />
        <RecentRequests />
        <div className="grid gap-4 max-md:gap-6 xl:grid-cols-2">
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
      <StatCards
        stats={stats}
        isError={isError}
        phoneStack
        className="grid-cols-2 max-md:-mx-3 md:grid-cols-3 xl:grid-cols-5"
      />
    </>
  );
}

/**
 * A white card with a title and "View all". On a phone it reaches to 4px from the edges of the
 * screen and its table fills it (Figma Dashboard version 01 – Mobile).
 */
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
    <section className="min-w-0 rounded-2xl bg-white max-md:-mx-3 max-md:overflow-hidden">
      <div
        className={cn(
          'flex items-center justify-between gap-3 pl-4 max-md:h-[60px] max-md:border-b-0 max-md:px-3',
          headerClass,
        )}
      >
        <h2 className="text-lg leading-6 font-semibold max-md:text-base">
          {title}
        </h2>
        <Link
          to={viewAll}
          aria-label={`View all: ${title}`}
          className={cn(compactButtonClass.small, 'max-md:h-9')}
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
      <div className="flex flex-col gap-3 p-4 max-md:p-0">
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

/** What the ⋯ menu of a payment needs. */
function paymentBooking(row: PaymentToCollect) {
  return {
    id: row.booking_request_id,
    request_number: row.request_number,
    customer_name: row.customer_name,
    actions: row.actions,
    deposit_link: row.kind === 'deposit' ? row.link : null,
  };
}

function PaymentPill({ kind }: { kind: PaymentToCollect['kind'] }) {
  return kind === 'deposit' ? (
    <Pill tone="blue">Deposit due</Pill>
  ) : (
    <Pill tone="yellow">Balance due</Pill>
  );
}

function PaymentsToCollect() {
  const phone = usePhone();
  const query = useQuery(bookingQueries.toCollect());
  const rows = query.data?.results ?? [];
  const empty = rows.length === 0 && (
    <QueryMessage query={query} empty="No payments to collect." />
  );
  return (
    <Card
      title="Payments to collect"
      viewAll="/payments"
      headerClass="h-14 border-b border-line pr-3"
    >
      {phone ? (
        <>
          <PhonePayments rows={rows} />
          {empty}
        </>
      ) : (
        <>
          {empty}
          <PaymentList rows={rows} />
        </>
      )}
    </Card>
  );
}

function PaymentList({ rows }: { rows: PaymentToCollect[] }) {
  return (
    <ul className="pb-4">
      {rows.map((row) => (
        <li
          key={`${row.booking_request_id}-${row.kind}`}
          className="flex items-center gap-4 border-b border-line p-4 text-xs last:border-b-0 md:gap-8"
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
            <p className="leading-4 font-semibold">{money(row.amount_cents)}</p>
            <p className="leading-[15px] text-muted">
              {row.kind === 'deposit' ? 'Deposit' : 'Balance'}
            </p>
          </div>
          <PaymentPill kind={row.kind} />
          <div className="flex">
            <BookingMenu booking={paymentBooking(row)} />
          </div>
        </li>
      ))}
    </ul>
  );
}

/** A phone's table of payments (Figma Dashboard version 01 – Mobile). */
function PhonePayments({ rows }: { rows: PaymentToCollect[] }) {
  return (
    <PhoneTable
      columns={[
        { label: 'Request', width: 112 },
        { label: 'Amount', width: 121 },
        { label: 'Status' },
      ]}
    >
      {rows.map((row) => (
        <PhoneRow key={`${row.booking_request_id}-${row.kind}`}>
          <PhoneCell>
            <p className="truncate text-sm leading-5 font-semibold">
              {row.request_number}
            </p>
            <PhoneSub>{row.customer_name}</PhoneSub>
          </PhoneCell>
          <PhoneCell>
            <p className="truncate text-sm leading-5 font-semibold">
              {money(row.amount_cents)}
            </p>
            <PhoneSub>
              {row.kind === 'deposit' ? 'Deposit' : 'Balance'}
            </PhoneSub>
          </PhoneCell>
          <PhoneCell>
            <div className="flex items-center justify-between gap-1">
              <div className="flex min-w-0 flex-col items-start gap-1.5">
                <PaymentPill kind={row.kind} />
                <p className="text-[11px] leading-[13px] text-muted">
                  {paymentNote(row)}
                </p>
              </div>
              <BookingMenu booking={paymentBooking(row)} />
            </div>
          </PhoneCell>
        </PhoneRow>
      ))}
    </PhoneTable>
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

/** A phone's names: "Highlight + Raw", "Raw Footage" (Figma Dashboard version 01 – Mobile). */
function phoneCoverageLabel(row: UpcomingMatch) {
  const label = coverageLabel(row);
  if (label === 'HL + RAW') return 'Highlight + Raw';
  return label === 'Raw footage' ? 'Raw Footage' : label;
}

function paymentStatus(row: UpcomingMatch) {
  return row.payment_status === 'paid_in_full'
    ? 'Paid in full'
    : 'Deposit paid';
}

function UpcomingMatches() {
  const phone = usePhone();
  const query = useQuery(bookingQueries.upcoming());
  const rows = query.data?.results ?? [];
  const empty = rows.length === 0 && (
    <QueryMessage query={query} empty="No upcoming matches." />
  );
  if (phone)
    return (
      <Card title="Upcoming matches" viewAll="/schedule" headerClass="">
        <PhoneMatches rows={rows} />
        {empty}
      </Card>
    );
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
          {empty}
        </div>
      </div>
    </Card>
  );
}

/** A phone's table of matches: the request's number in the last column opens it. */
function PhoneMatches({ rows }: { rows: UpcomingMatch[] }) {
  return (
    <PhoneTable
      columns={[
        { label: 'Match time', width: 96 },
        { label: 'Team · players', width: 137 },
        { label: 'Coverage' },
      ]}
    >
      {rows.map((row) => (
        <PhoneRow key={row.id}>
          <PhoneCell>
            <p className="truncate text-sm leading-5 font-semibold">
              {row.time_label}
            </p>
            <PhoneSub>{row.day_label}</PhoneSub>
          </PhoneCell>
          <PhoneCell>
            <p className="truncate text-sm leading-5 font-semibold">
              {[row.team_name, row.age_group].filter(Boolean).join(' · ')}
            </p>
            <PhoneSub>
              {[
                row.opponent && `vs ${row.opponent}`,
                row.coverage === 'whole_team'
                  ? 'Whole team'
                  : count(row.player_count ?? 0, 'player'),
              ]
                .filter(Boolean)
                .join(' · ')}
            </PhoneSub>
          </PhoneCell>
          <PhoneCell>
            <div className="flex flex-col items-start gap-1">
              <span className="max-w-full truncate rounded-full bg-canvas px-2 py-[3px] text-[11px] leading-4 font-medium">
                {phoneCoverageLabel(row)}
              </span>
              <PhoneSub>
                <Link
                  to={`/booking-requests/${row.booking_request_id}`}
                  className="after:absolute after:inset-0 focus-visible:outline-none focus-visible:after:outline-2 focus-visible:after:-outline-offset-2 focus-visible:after:outline-ink"
                >
                  {row.request_number}
                </Link>
                {` · ${paymentStatus(row)}`}
              </PhoneSub>
            </div>
          </PhoneCell>
        </PhoneRow>
      ))}
    </PhoneTable>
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
        <p className="whitespace-nowrap text-muted">{paymentStatus(row)}</p>
      </td>
      <td className="py-4 pr-2">{coverageLabel(row)}</td>
    </tr>
  );
}
