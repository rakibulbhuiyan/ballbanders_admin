import { Fragment, useState, type FormEvent, type ReactNode } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link, Outlet, useParams } from 'react-router';
import {
  addNote,
  balanceLinkSent,
  bookingQueries,
  isBooked,
  isPaidInFull,
  isPartlyApproved,
  type BookingAction,
  type BookingDetail,
  type BookingMatch,
  type Overlap,
  type Overlaps,
} from '@/api/bookings';
import { errorMessage } from '@/api/errors';
import { pricingQueries } from '@/api/pricing';
import backIcon from '@/assets/admin/icon-chevron-left.svg';
import { depositBreakdown, matchTotal } from '@/components/approve-dialog';
import { BookingActionButton } from '@/components/booking-actions';
import { BookingMenu } from '@/components/booking-menu';
import { compactButtonClass } from '@/components/button';
import { StatusPill } from '@/components/pill';
import { QueryMessage } from '@/components/query-message';
import { RequestBanners } from '@/components/request-banner';
import { useToast } from '@/components/toast';
import { cn } from '@/lib/cn';
import { count, dateTimeLabel, matchNames, money } from '@/lib/format';
import { usePhone } from '@/lib/use-phone';

/** The breadcrumb of a request: "R-1050". */
export function RequestNumber({ id }: { id: string }) {
  const detail = useQuery(bookingQueries.detail(id));
  return detail.data?.request_number ?? 'Request';
}

/** Figma 05 to 17: one request, from the review to the delivery. 22d and 22i once cancelled. */
export function BookingRequestPage() {
  const { id = '' } = useParams();
  const detail = useQuery(bookingQueries.detail(id));
  const booking = detail.data;
  const overlaps = useQuery({
    ...bookingQueries.overlaps(id, booking?.event_id ?? ''),
    // Only a request under review shows them.
    enabled: booking?.status === 'pending_review' && booking.flags.length > 0,
  });

  if (!booking)
    return (
      <div className="rounded-2xl bg-white">
        <QueryMessage query={detail} empty="" />
      </div>
    );

  return (
    <div className="flex flex-col gap-5 max-md:gap-4">
      <Heading booking={booking} />
      <RequestBanners booking={booking} overlaps={overlaps.data} />
      {/* On a phone every card is 16px from the next (Figma 09 – Mobile). */}
      <div className="mt-1 grid items-start gap-4 max-md:mt-0 lg:grid-cols-[minmax(0,1fr)_372px]">
        <div className="flex min-w-0 flex-col gap-4">
          <Matches booking={booking} overlaps={overlaps.data} />
          <Players booking={booking} />
        </div>
        <div className="flex min-w-0 flex-col gap-4">
          <Customer booking={booking} />
          <Pricing booking={booking} />
          {/* The key empties the box when another request opens. */}
          <InternalNotes key={booking.id} booking={booking} />
        </div>
      </div>
      {/* The Edit booking drawer. */}
      <Outlet />
    </div>
  );
}

/** The lime button is the next step: the first of these that is allowed. */
const mainActions: BookingAction[] = [
  'approve',
  'mark_delivered',
  'resend_deposit_link',
  'send_balance_link',
  'resend_balance_link',
];

/**
 * The number, the facts under it, the next step and the ⋯ menu. On a phone the ⋯ menu is beside
 * the number and holds the next step too, as the header's buttons are on the list (Figma 05 and
 * 02 – Mobile).
 */
function Heading({ booking }: { booking: BookingDetail }) {
  const phone = usePhone();
  const actions: BookingAction[] = booking.actions;
  const main = mainActions.find((action) => actions.includes(action));
  const isApproved = booking.status === 'approved';
  const others = actions.filter(
    (action) =>
      action !== 'view' &&
      action !== main &&
      // Once approved, the way out on this page is Cancel booking (Figma 09c).
      !(isApproved && action === 'mark_unavailable'),
  );
  // While the deposit is due the banner says it (Figma 09). Not once paid, closed or
  // cancelled (11, 15, 17, 22d).
  const showApproved = isApproved
    ? isPartlyApproved(booking)
    : booking.status === 'pending_review' || booking.status === 'unavailable';
  const facts = [
    `Received ${dateTimeLabel(booking.created_at)}`,
    showApproved &&
      booking.approved_at &&
      `Approved ${dateTimeLabel(booking.approved_at)}`,
    booking.event_name,
    // The add-on is in the Matches and Pricing cards.
    booking.service_label.replace(/ \+ (Ballbandars )?Instagram .*$/, ''),
  ];
  const menuActions = phone && main ? [main, ...others] : others;
  const menu = menuActions.length > 0 && (
    <BookingMenu booking={booking} actions={menuActions} variant="page" />
  );
  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-3 max-md:pt-1">
      <div className="min-w-60 flex-1">
        <div className="flex items-center gap-2.5">
          <Link
            to="/booking-requests"
            aria-label="Back to booking requests"
            className="-ml-0.5 shrink-0 rounded-full p-0.5 hover:bg-white focus-visible:outline-2 focus-visible:outline-ink"
          >
            <img src={backIcon} alt="" width={20} height={20} />
          </Link>
          <h1 className="text-[28px] leading-[34px] font-semibold max-md:flex-1">
            {booking.request_number}
          </h1>
          {phone && menu}
        </div>
        <p className="mt-1.5 text-sm leading-[17px] text-body max-md:leading-5">
          {facts.filter(Boolean).join(' · ')}
        </p>
      </div>
      {!phone && (
        <div className="flex items-center gap-4">
          {main && <BookingActionButton booking={booking} action={main} />}
          {menu}
        </div>
      )}
    </div>
  );
}

/** On a phone it reaches to 4px from the edges of the screen (Figma 05 – Mobile). */
function Card({
  title,
  flush = false,
  children,
}: {
  title: string;
  /** The content fills the card, without the 16px around it. */
  flush?: boolean;
  children: ReactNode;
}) {
  return (
    <section aria-label={title} className="rounded-2xl bg-white max-md:-mx-3">
      <h2 className="border-b border-line px-4 py-3 text-lg leading-[1.45] font-semibold max-md:px-3 max-md:py-3.5">
        {title}
      </h2>
      {flush ? children : <div className="p-4 max-md:px-3">{children}</div>}
    </section>
  );
}

function Table({
  columns,
  children,
}: {
  /** With Figma's widths. A column grows when its text needs more. */
  columns: [label: string, width?: number][];
  children: ReactNode;
}) {
  return (
    <div className="overflow-x-auto rounded-xl border border-line">
      <table className="table-cards w-full text-left text-[13px] leading-[1.4] md:min-w-[700px]">
        <thead className="h-[33px] bg-canvas text-xs text-body">
          <tr>
            {columns.map(([label, width]) => (
              <th
                key={label}
                style={{ width }}
                // On one line: at 1440px "Same match" and "Age group" have little room.
                className={cn(cellClass, 'font-medium whitespace-nowrap')}
              >
                {label}
              </th>
            ))}
          </tr>
        </thead>
        {children}
      </table>
    </div>
  );
}

const cellClass = 'pr-2 md:first:pl-3.5 md:last:pr-3.5';

function Cell({
  label,
  children,
}: {
  /** The name of its column. A phone shows it beside the value. */
  label: string;
  children: ReactNode;
}) {
  return (
    <td
      data-label={label}
      className={cn(cellClass, 'h-[41px] py-1.5 font-medium whitespace-nowrap')}
    >
      {children ?? '—'}
    </td>
  );
}

function Matches({
  booking,
  overlaps,
}: {
  booking: BookingDetail;
  overlaps?: Overlaps;
}) {
  const phone = usePhone();
  const isTeam = booking.coverage === 'whole_team';
  const isPending = booking.status === 'pending_review';
  const hasConflict = booking.flags.some(({ kind }) => kind === 'conflict');
  // With nothing left out, every match has the status of the request (Figma 09, 11, 15 and 22d).
  // A cancelled match says so in its own row (22i).
  const showLastColumn =
    isPending ||
    // A phone has the banner only (Figma 16 – Mobile).
    (booking.status === 'unavailable' && !phone) ||
    isPartlyApproved(booking);
  const lastColumn = !isPending
    ? 'Status'
    : isTeam || hasConflict
      ? 'Conflict'
      : 'Same match';
  const columns: [string, number?][] = [
    ['Match', 58],
    // Even, as in Figma 11. Team Coverage has more columns to share the room.
    ...['Date', 'Kickoff', 'Field', 'Opponent'].map(
      (label): [string, number?] => (isTeam ? [label] : [label, 112]),
    ),
    ...(isTeam
      ? ([['Format'], ['Publication'], ['Total']] as [string][])
      : ([
          ['Players', 64],
          ['Format', 56],
          ['Rate', 72],
        ] as [string, number][])),
    ...(showLastColumn ? ([[lastColumn]] as [string][]) : []),
  ];

  /** The Status, Conflict or Same match column. */
  const lastCell = (match: BookingMatch) => {
    const found = overlaps?.[match.id];
    if (!isPending)
      return (
        <StatusPill
          status={
            match.cancelled
              ? 'cancelled'
              : match.unavailable
                ? 'unavailable'
                : booking.status
          }
        />
      );
    if (booking.flags.length === 0 || found?.length === 0)
      // A phone says nothing under the price for no same match (Figma 08b – Mobile).
      return phone && lastColumn !== 'Conflict' ? null : (
        <NoOverlap column={lastColumn} />
      );
    // Not loaded: never say "No conflict" without knowing it.
    if (!found) return <span className="text-muted">…</span>;
    return phone ? (
      <PhoneOverlaps overlaps={found} />
    ) : (
      <OverlapChips overlaps={found} />
    );
  };

  if (phone)
    return (
      <Card title="Matches" flush>
        <ul>
          {booking.matches.map((match) => (
            <PhoneMatch
              key={match.id}
              booking={booking}
              match={match}
              last={showLastColumn && lastCell(match)}
            />
          ))}
        </ul>
      </Card>
    );

  return (
    <Card title="Matches">
      <Table columns={columns}>
        <tbody>
          {booking.matches.map((match) => {
            const found = overlaps?.[match.id];
            const conflict = found?.some(({ kind }) => kind === 'conflict');
            const rowClass = cn(
              conflict && 'bg-danger-bg',
              (booking.status === 'unavailable' ||
                match.unavailable ||
                match.cancelled) &&
                'text-muted',
            );
            return (
              <Fragment key={match.id}>
                <tr
                  className={cn(
                    'border-t border-line',
                    rowClass,
                    // Not its Status pill.
                    match.cancelled &&
                      (showLastColumn
                        ? '*:not-last:line-through'
                        : '*:line-through'),
                  )}
                >
                  <Cell label="Match">{match.match_number}</Cell>
                  <Cell label="Date">{match.day_label}</Cell>
                  <Cell label="Kickoff">{match.time_label}</Cell>
                  <Cell label="Field">{match.field}</Cell>
                  <Cell label="Opponent">{match.opponent}</Cell>
                  {isTeam ? (
                    <>
                      <Cell label="Format">{match.format_label}</Cell>
                      <Cell label="Publication">
                        {match.add_on_cents > 0
                          ? `+${money(match.add_on_cents)}`
                          : null}
                      </Cell>
                      <Cell label="Total">
                        {money(match.rate_cents + match.add_on_cents)}
                      </Cell>
                    </>
                  ) : (
                    <>
                      <Cell label="Players">{match.player_count}</Cell>
                      <Cell label="Format">{match.format_label}</Cell>
                      <Cell label="Rate">{rate(match)}</Cell>
                    </>
                  )}
                  {showLastColumn && (
                    <Cell label={lastColumn}>{lastCell(match)}</Cell>
                  )}
                </tr>
                {match.note && (
                  <SubRow columns={columns.length} className={rowClass}>
                    <strong className="font-semibold">Customer note:</strong>{' '}
                    {match.note}
                  </SubRow>
                )}
                {match.cancelled && (
                  <SubRow columns={columns.length}>
                    <strong className="font-semibold">
                      {`Match ${match.match_number} cancelled`}
                    </strong>
                    {cancelledText(booking, match.cancelled)}
                  </SubRow>
                )}
              </Fragment>
            );
          })}
        </tbody>
      </Table>
    </Card>
  );
}

/** The grey line under a match: the customer's note, or why it was cancelled. */
function SubRow({
  columns,
  className,
  children,
}: {
  columns: number;
  className?: string;
  children: ReactNode;
}) {
  return (
    <tr className={cn('max-md:pt-0!', className, 'bg-canvas')}>
      <td
        colSpan={columns}
        className="h-[41px] px-3.5 py-2 text-xs leading-4 max-md:col-span-2"
      >
        {children}
      </td>
    </tr>
  );
}

const extras = {
  instagram_publication: ' + Ballbandars Instagram Publication',
  instagram_carousel: ' + Instagram Carousel',
};

/**
 * A match on a phone: its number and day, the time, field, opponent and video, with its price and
 * its status or overlaps on the right (Figma 05 – Mobile). The rate is per player: "$175 × 2"
 * (08b). The customer's note is a line of its own under it (06).
 */
function PhoneMatch({
  booking,
  match,
  last,
}: {
  booking: BookingDetail;
  match: BookingMatch;
  /** The Status, Conflict or Same match column, if the request shows it. */
  last: ReactNode;
}) {
  const muted = match.unavailable || match.cancelled;
  const facts = [
    match.time_label,
    match.field,
    match.opponent && `vs ${match.opponent}`,
    booking.coverage !== 'whole_team' &&
      count(match.player_count ?? 1, 'player'),
    `${match.format_label ?? ''}${match.add_on ? extras[match.add_on] : ''}`,
  ];
  const struck = match.cancelled && 'line-through';
  const noteClass =
    'border-t border-line bg-canvas/70 px-3 py-4 text-[13px] leading-[18px] text-body';
  return (
    <li
      className={cn(
        'border-t border-line first:border-t-0',
        muted && 'text-muted',
      )}
    >
      <div className="flex justify-between gap-3 px-3 py-4">
        <div className={cn('max-w-[260px] min-w-0 flex-1', struck)}>
          <p className="text-sm leading-5 font-semibold">
            {`Match ${match.match_number} · ${match.day_label}`}
          </p>
          <p className="mt-0.5 text-[13px] leading-[18px] text-muted">
            {facts.filter(Boolean).join(' · ')}
          </p>
        </div>
        <div className="flex shrink-0 flex-col items-end gap-0.5 text-right">
          <p className={cn('text-sm leading-5 font-semibold', struck)}>
            {booking.coverage === 'whole_team'
              ? money(matchTotal(match))
              : rate(match)}
          </p>
          {last && <div className="text-[13px] leading-[18px]">{last}</div>}
        </div>
      </div>
      {match.note && (
        <p className={noteClass}>
          <strong className="font-semibold">Customer note:</strong> {match.note}
        </p>
      )}
      {match.cancelled && (
        <p className={noteClass}>
          <strong className="font-semibold">
            {`Match ${match.match_number} cancelled`}
          </strong>
          {cancelledText(booking, match.cancelled)}
        </p>
      )}
    </li>
  );
}

/**
 * On a phone: "Conflict with R-1046" in red, on two lines as in Figma 05 – Mobile. The box is as
 * wide as "Same match ·" (08b).
 */
function PhoneOverlaps({ overlaps }: { overlaps: Overlap[] }) {
  const conflicts = overlaps.filter(({ kind }) => kind === 'conflict');
  const same = overlaps.filter(({ kind }) => kind === 'same_match');
  const linkClass =
    'block max-w-[84px] hover:underline focus-visible:outline-2 focus-visible:outline-ink';
  return (
    <>
      {conflicts.map((other) => (
        <Link
          key={other.match_id}
          to={`/booking-requests/${other.booking_request_id}`}
          className={cn(linkClass, 'text-danger')}
        >
          {`Conflict with ${other.request_number}`}
        </Link>
      ))}
      {same.length > 1 ? (
        // The banner names them.
        <p className="max-w-[84px] text-blue">{`Same match · ${same.length} others`}</p>
      ) : (
        same.map((other) => (
          <Link
            key={other.match_id}
            to={`/booking-requests/${other.booking_request_id}`}
            className={cn(linkClass, 'text-blue')}
          >
            {other.label}
          </Link>
        ))
      )}
    </>
  );
}

/** " · Weather · $50 refunded on Thu, Oct 15 · 10:30 AM. Matches 1 and 3 stay booked." */
function cancelledText(
  booking: BookingDetail,
  cancelled: NonNullable<BookingMatch['cancelled']>,
) {
  const when = dateTimeLabel(cancelled.cancelled_at);
  const refunded = cancelled.refunded_cents ?? 0;
  const refund =
    refunded > 0
      ? `${money(refunded)} refunded on ${when}`
      : cancelled.paid_cents > 0
        ? `No refund · ${when}`
        : when;
  const note = cancelled.note ? `: ${cancelled.note}` : '';
  const booked = booking.matches.filter(isBooked);
  const stay =
    booking.status === 'cancelled' || booked.length === 0
      ? ''
      : ` ${matchNames(booked)} ${booked.length === 1 ? 'stays' : 'stay'} booked.`;
  return ` · ${cancelled.reason_label}${note} · ${refund}.${stay}`;
}

/** "$200", or "$175 × 2" for two players. */
function rate(match: BookingMatch) {
  const players = match.player_count ?? 1;
  return players > 1
    ? `${money(match.rate_cents)} × ${players}`
    : money(match.rate_cents);
}

function NoOverlap({ column }: { column: string }) {
  return (
    <span className="font-normal text-muted">
      {column === 'Conflict' ? 'No conflict' : '—'}
    </span>
  );
}

/** The requests a match overlaps. Each one opens that request. */
function OverlapChips({ overlaps }: { overlaps: Overlap[] }) {
  const same = overlaps.filter(({ kind }) => kind === 'same_match');
  const chip =
    'inline-flex rounded-full border px-[7px] py-1.5 text-[10px] leading-3 font-medium';
  const linkClass = `${chip} hover:underline focus-visible:outline-2 focus-visible:outline-ink`;
  return (
    <span className="flex flex-wrap gap-1">
      {overlaps
        .filter(({ kind }) => kind === 'conflict')
        .map((other) => (
          <Link
            key={other.match_id}
            to={`/booking-requests/${other.booking_request_id}`}
            aria-label={other.label}
            className={cn(linkClass, 'border-danger text-danger')}
          >
            {other.request_number}
          </Link>
        ))}
      {same.length > 1 ? (
        // The banner names them.
        <span className={cn(chip, 'border-blue text-blue')}>
          {`Same match · ${same.length} others`}
        </span>
      ) : (
        same.map((other) => (
          <Link
            key={other.match_id}
            to={`/booking-requests/${other.booking_request_id}`}
            className={cn(linkClass, 'border-blue text-blue')}
          >
            {other.label}
          </Link>
        ))
      )}
    </span>
  );
}

function Players({ booking }: { booking: BookingDetail }) {
  const phone = usePhone();
  const { players, matches } = booking;
  // One player is in every match (Figma 09).
  const showMatches = players.length > 1 && matches.length > 1;
  // Whole team: the team of each match, once. The API has no league for a team.
  const teams = matches.filter(
    (match, index) =>
      matches.findIndex(
        (other) =>
          other.team_name === match.team_name &&
          other.age_group === match.age_group,
      ) === index,
  );
  const matchList = (playerId: string) =>
    matches
      .filter((match) => match.player_ids.includes(playerId))
      .map((match) => match.match_number)
      .join(', ');

  // On a phone, each player's facts under their name, as in the Customer card (Figma 05 and
  // 08b – Mobile).
  if (phone)
    return (
      <Card title="Players" flush>
        <ul>
          {players.map((player) => (
            <PhonePlayer key={player.id} title={player.name}>
              <Fact label="Club / team">{player.club_team}</Fact>
              <Fact label="League">{player.league}</Fact>
              <Fact label="Age group">{player.age_group}</Fact>
              <Fact label="Jersey">{player.jersey || null}</Fact>
              <Fact label="Position">{player.position || null}</Fact>
              {showMatches && (
                <Fact label="Matches">{matchList(player.id) || null}</Fact>
              )}
            </PhonePlayer>
          ))}
          {players.length === 0 &&
            teams.map((team) => (
              <PhonePlayer key={team.id} title="Whole team">
                <Fact label="Club / team">{team.team_name}</Fact>
                <Fact label="League">{null}</Fact>
                <Fact label="Age group">{team.age_group}</Fact>
                <Fact label="Jersey">{null}</Fact>
                <Fact label="Position">{null}</Fact>
              </PhonePlayer>
            ))}
        </ul>
      </Card>
    );

  return (
    <Card title="Players">
      <Table
        columns={[
          'Player',
          'Club / team',
          'League',
          'Age group',
          'Jersey',
          'Position',
          ...(showMatches ? ['Matches'] : []),
        ].map((label) => [label, 115])}
      >
        <tbody>
          {players.map((player) => (
            <tr key={player.id} className="border-t border-line">
              <Cell label="Player">{player.name}</Cell>
              <Cell label="Club / team">{player.club_team}</Cell>
              <Cell label="League">{player.league}</Cell>
              <Cell label="Age group">{player.age_group}</Cell>
              <Cell label="Jersey">{player.jersey || null}</Cell>
              <Cell label="Position">{player.position || null}</Cell>
              {showMatches && (
                <Cell label="Matches">{matchList(player.id) || null}</Cell>
              )}
            </tr>
          ))}
          {players.length === 0 &&
            teams.map((team) => (
              <tr key={team.id} className="border-t border-line">
                <Cell label="Player">Whole team</Cell>
                <Cell label="Club / team">{team.team_name}</Cell>
                <Cell label="League">{null}</Cell>
                <Cell label="Age group">{team.age_group}</Cell>
                <Cell label="Jersey">{null}</Cell>
                <Cell label="Position">{null}</Cell>
              </tr>
            ))}
        </tbody>
      </Table>
    </Card>
  );
}

function PhonePlayer({
  title,
  children,
}: {
  title: string;
  children: ReactNode;
}) {
  return (
    <li className="border-t border-line px-3 py-4 first:border-t-0">
      <p className="text-sm leading-5 font-semibold">{title}</p>
      <dl className="mt-2 flex flex-col gap-2">{children}</dl>
    </li>
  );
}

/** A label on the left and its value on the right. Lines are 26px apart on a phone (Figma 05). */
function Fact({
  label,
  strong = false,
  struck = false,
  children,
}: {
  label: string;
  strong?: boolean;
  /** A cancelled match: struck through and grey (Figma 22i). */
  struck?: boolean;
  children: ReactNode;
}) {
  return (
    <div
      className={cn(
        'flex justify-between gap-4',
        strong
          ? 'text-sm leading-[17px] font-semibold max-md:leading-5'
          : 'text-[13px] leading-4 max-md:leading-[18px]',
        struck && 'line-through',
      )}
    >
      {/* Darker on a phone (Figma 05 – Mobile). */}
      <dt
        className={cn(
          'max-md:text-[13px] max-md:text-body',
          !strong && 'text-muted',
        )}
      >
        {label}
      </dt>
      <dd
        className={cn(
          'min-w-0 text-right break-words',
          !strong && 'font-medium',
          struck && 'text-muted',
        )}
      >
        {children ?? '—'}
      </dd>
    </div>
  );
}

function Customer({ booking }: { booking: BookingDetail }) {
  return (
    <Card title="Customer">
      <dl className="flex flex-col gap-2">
        <Fact label="Name">{booking.customer_name}</Fact>
        <Fact label="Email">{booking.customer_email}</Fact>
        <Fact label="Phone">{booking.customer_phone}</Fact>
        <Fact label="Relationship">{booking.customer_relationship_label}</Fact>
      </dl>
    </Card>
  );
}

/** Paid in full, then cancelled with all of it refunded (Figma 22d2). */
const isAllRefunded = ({ status, pricing }: BookingDetail) =>
  status === 'cancelled' &&
  pricing.balance_paid_cents !== null &&
  pricing.refunded_cents ===
    (pricing.deposit_paid_cents ?? 0) + pricing.balance_paid_cents;

/** Figma 09 and 11; 22d, 22d2 and 22i with refunds. */
function Pricing({ booking }: { booking: BookingDetail }) {
  const { pricing } = booking;
  const deposit = `(${depositBreakdown(booking)})`;
  // Each payment says it was refunded, so no Refunded line (Figma 22d2).
  const refunded = isAllRefunded(booking) ? ' · refunded' : '';
  const isUnavailable = booking.status === 'unavailable';
  return (
    <Card title="Pricing">
      <dl className="flex flex-col gap-2">
        {pricing.lines.map((line) => (
          <Fact
            key={`${line.label}-${line.kind}`}
            label={line.label}
            struck={line.cancelled}
          >
            <span
              className={cn(
                booking.matches.some(
                  (match) =>
                    match.unavailable &&
                    match.match_number === line.match_number,
                ) && 'text-muted',
              )}
            >
              {money(line.amount_cents)}
            </span>
          </Fact>
        ))}
        <div className="mt-1 mb-2 border-t border-line pt-3">
          <Fact label="Total" strong>
            {money(booking.total_cents)}
          </Fact>
        </div>
        {pricing.deposit_paid_cents !== null ? (
          <Fact label={`Deposit paid ${deposit}${refunded}`}>
            {money(pricing.deposit_paid_cents)}
          </Fact>
        ) : isUnavailable ? (
          // Figma 16
          <Fact label="Deposit">Not taken</Fact>
        ) : (
          <Fact
            label={`Deposit ${deposit}${booking.status === 'approved' ? ' · due' : ''}`}
          >
            {money(booking.deposit_cents)}
            {booking.status === 'expired' && ' · not paid'}
          </Fact>
        )}
        {!refunded &&
          booking.refunds.map((refund) => (
            <Fact key={refund.id} label={refund.label}>
              {`−${money(refund.amount_cents)}`}
            </Fact>
          ))}
        {pricing.balance_paid_cents !== null ? (
          <Fact label={`Balance paid${refunded}`}>
            {money(pricing.balance_paid_cents)}
          </Fact>
        ) : (
          // Nothing more is collected once cancelled (Figma 22d).
          booking.status !== 'cancelled' && (
            <Fact
              label={
                pricing.deposit_paid_cents === null
                  ? 'Remaining balance'
                  : balanceLinkSent(booking)
                    ? 'Balance due · link sent'
                    : 'Balance due'
              }
            >
              {isUnavailable ? null : money(booking.balance_cents)}
            </Fact>
          )
        )}
      </dl>
      <PricingNote booking={booking} />
    </Card>
  );
}

function PricingNote({ booking }: { booking: BookingDetail }) {
  const pricing = useQuery(pricingQueries.published()).data;
  const cancelled = booking.matches.filter((match) => match.cancelled);
  let text = '';
  if (booking.status === 'cancelled') {
    text = isAllRefunded(booking)
      ? 'Booking cancelled and fully refunded. Nothing left to collect.'
      : 'Booking cancelled. Nothing left to collect.';
  } else if (cancelled.length > 0) {
    // Figma 22i
    const refunded = cancelled.reduce(
      (sum, match) => sum + (match.cancelled?.refunded_cents ?? 0),
      0,
    );
    const booked = booking.matches.filter(isBooked).length;
    text = `${matchNames(cancelled)} cancelled${refunded > 0 ? ` and ${money(refunded)} refunded` : ''}. New total ${money(booking.total_cents)} for ${count(booked, 'match', 'matches')}.`;
  } else if (booking.status === 'confirmed' && !booking.balance_paid_at) {
    // Figma 13 once the link is out, else 11
    text = balanceLinkSent(booking)
      ? 'The final files are delivered after the balance is paid.'
      : 'Collect the balance after the review version and agreed revisions, before the final files. Send a Stripe link or an invoice.';
  } else if (booking.status === 'unavailable') {
    // Figma 16
    text = 'No payment was taken for this request.';
  } else if (booking.status === 'expired') {
    // Figma 17
    const hours = pricing?.deposits.payment_window_hours;
    text = `The slot is released. A new link restarts the ${hours ? `${hours}-hour` : 'payment'} window.`;
  } else if (isPaidInFull(booking)) {
    // Figma 15 and 15b
    text = 'Paid in full. Nothing left to collect.';
  } else if (booking.status === 'approved') {
    text = isPartlyApproved(booking)
      ? 'The balance is collected after the review version and revisions.'
      : 'Use Confirm deposit only if Stripe received the payment but this booking didn’t update.';
  } else if (booking.status === 'pending_review') {
    const hours = pricing?.deposits.payment_window_hours;
    const isPerPlayer =
      booking.coverage === 'players' &&
      (booking.matches.length > 1 || booking.players.length > 1);
    text = [
      isPerPlayer && 'Rate is per player per match.',
      isPerPlayer &&
        booking.matches.some((match) => match.add_on_cents > 0) &&
        'Add-ons are priced per player per match and don’t change the deposit.',
      'Approving sends a Stripe deposit link to the customer.',
      hours && `They have ${count(hours, 'hour')} to pay.`,
    ]
      .filter(Boolean)
      .join(' ');
  }
  if (!text) return null;
  return (
    <p className="mt-4 text-xs leading-[15px] text-body">
      <strong className="font-semibold text-ink">Note:</strong> {text}
    </p>
  );
}

function InternalNotes({ booking }: { booking: BookingDetail }) {
  const toast = useToast();
  const queryClient = useQueryClient();
  const [text, setText] = useState('');
  const add = useMutation({
    mutationFn: (body: string) => addNote(booking.id, body),
    onSuccess: ({ message, booking_request }) => {
      setText('');
      toast(message);
      queryClient.setQueryData(
        bookingQueries.detail(booking.id).queryKey,
        booking_request,
      );
    },
    onError: (error) => toast(errorMessage(error), 'error'),
  });

  function onSubmit(event: FormEvent) {
    event.preventDefault();
    if (text.trim() && !add.isPending) add.mutate(text.trim());
  }

  return (
    <Card title="Internal notes">
      {booking.internal_notes.length > 0 && (
        <ul className="mb-4 flex flex-col gap-3 max-md:mb-3">
          {booking.internal_notes.map((note) => (
            <li
              key={note.id}
              className="rounded-lg bg-canvas px-2.5 py-2 max-md:px-3 max-md:py-2.5"
            >
              <p className="text-[13px] leading-[1.4] break-words whitespace-pre-line max-md:text-sm max-md:leading-5">
                {note.body}
              </p>
              <p className="mt-0.5 text-xs leading-[1.45] text-muted max-md:mt-1 max-md:leading-[15px] max-md:text-body">
                {`${note.created_by_name} · ${dateTimeLabel(note.created_at)}`}
              </p>
            </li>
          ))}
        </ul>
      )}
      <form onSubmit={onSubmit} className="flex items-center gap-2">
        <input
          aria-label="Internal note"
          placeholder="Add a note. Only admins see this."
          maxLength={2000}
          value={text}
          onChange={(event) => setText(event.target.value)}
          className="h-10 min-w-0 flex-1 rounded-lg border border-line px-3 text-[13px] outline-none placeholder:text-muted focus-visible:border-ink max-md:text-sm"
        />
        <button
          type="submit"
          disabled={add.isPending}
          aria-busy={add.isPending || undefined}
          className={cn(compactButtonClass.primary, 'h-10')}
        >
          Add
        </button>
      </form>
    </Card>
  );
}
