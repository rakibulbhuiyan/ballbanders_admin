import type { ReactNode } from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  balanceLinkSent,
  isBooked,
  isPaidInFull,
  isPartlyApproved,
  type BookingDetail,
  type BookingMatch,
  type Overlap,
  type Overlaps,
  largeGroupsOf,
} from '@/api/bookings';
import { pricingQueries } from '@/api/pricing';
import alertBlueIcon from '@/assets/admin/icon-alert-blue.svg';
import alertGreyIcon from '@/assets/admin/icon-alert-grey.svg';
import alertRedIcon from '@/assets/admin/icon-alert-red.svg';
import checkBlueIcon from '@/assets/admin/icon-check-circle-blue.svg';
import checkIcon from '@/assets/admin/icon-check-circle-green.svg';
import clockIcon from '@/assets/admin/icon-clock-blue.svg';
import usersIcon from '@/assets/admin/icon-users-blue.svg';
import { cn } from '@/lib/cn';
import {
  count,
  dateTimeLabel,
  listLabel,
  matchesLabel,
  matchNames,
  money,
  timeLeft,
} from '@/lib/format';
import { usePhone } from '@/lib/use-phone';

/**
 * What needs attention on a request: conflicts and same matches, the link that is out, the
 * balance still due, that all is paid or delivered, or why it was declined, expired or cancelled.
 * A group of more than 6 players with other requests comes first, whatever the status.
 */
export function RequestBanners(props: {
  booking: BookingDetail;
  /** Undefined while loading, or when the schedule could not be read. */
  overlaps?: Overlaps;
}) {
  const groups = largeGroupsOf(props.booking);
  return (
    <>
      {groups.length > 0 && <LargeGroupBanner groups={groups} />}
      <StatusBanners {...props} />
    </>
  );
}

/**
 * Separate requests that add up to more than 6 players from one team in a match. Nothing was
 * changed automatically: Ballbandars reviews them (client, Jan 1, 2027).
 */
function LargeGroupBanner({ groups }: { groups: BookingDetail['large_groups'] }) {
  return (
    <Banner tone="red" icon={alertRedIcon} title="Group over 6 players · review">
      {groups.map((group) => group.label).join(' ')}{' '}
      The players keep the 4–6 player rate and nothing became Team Coverage.
      Agree a custom price with the customer if needed.
    </Banner>
  );
}

function StatusBanners({
  booking,
  overlaps,
}: {
  booking: BookingDetail;
  overlaps?: Overlaps;
}) {
  const phone = usePhone();
  if (booking.status === 'approved')
    return <ApprovedBanner booking={booking} />;
  if (booking.status === 'delivered')
    return <DeliveredBanner booking={booking} />;
  if (booking.status === 'confirmed')
    return isPaidInFull(booking) ? (
      <PaidInFullBanner booking={booking} />
    ) : (
      <BalanceDueBanner booking={booking} />
    );
  if (booking.status === 'expired') return <ExpiredBanner booking={booking} />;
  if (booking.cancellation)
    return (
      <CancelledBanner booking={booking} cancellation={booking.cancellation} />
    );
  // Figma 16 – Mobile
  if (phone && booking.status === 'unavailable')
    return (
      <Banner
        tone="red"
        icon={alertRedIcon}
        title="Marked unavailable · no deposit taken"
      >
        {booking.unavailable_at && `${dateTimeLabel(booking.unavailable_at)}. `}
        {`${booking.customer_name} was sent the “Coverage unavailable” email.`}
      </Banner>
    );
  if (booking.unavailability)
    return (
      <Banner
        tone="red"
        icon={alertRedIcon}
        title={`Unavailable · ${booking.unavailability.reason_label}`}
      >
        {booking.unavailability.note
          ? `Note to customer: ${booking.unavailability.note}`
          : 'No note to the customer.'}
      </Banner>
    );
  if (booking.status !== 'pending_review') return null;

  const flagged = (kind: Overlap['kind']) =>
    booking.flags.filter((flag) => flag.kind === kind);
  return (
    <>
      {flagged('conflict').length > 0 && (
        <ConflictBanner
          booking={booking}
          overlaps={overlaps}
          others={flagged('conflict').map((flag) => flag.request_number)}
        />
      )}
      {flagged('same_match').length > 0 && (
        <SameMatchBanner
          booking={booking}
          overlaps={overlaps}
          others={flagged('same_match').map((flag) => flag.request_number)}
        />
      )}
    </>
  );
}

type OverlapBannerProps = {
  booking: BookingDetail;
  overlaps?: Overlaps;
  /** The request numbers, for when the matches are not known. */
  others: string[];
};

/** The matches of a request that overlap, with what they overlap. */
function matchesWith(
  kind: Overlap['kind'],
  { booking, overlaps }: OverlapBannerProps,
) {
  return booking.matches.flatMap((match) => {
    const others = (overlaps?.[match.id] ?? []).filter((o) => o.kind === kind);
    return others.length > 0 ? [{ match, others }] : [];
  });
}

const matchPlace = (match: BookingMatch) =>
  `${match.day_label} · ${match.time_label} · ${match.field}`;

/** " Match 2 has no conflict." Empty when every match overlaps. */
function restText(
  booking: BookingDetail,
  found: { match: BookingMatch }[],
  what: string,
) {
  const rest = booking.matches.filter(
    (match) => !found.some((item) => item.match.id === match.id),
  );
  if (rest.length === 0) return '';
  return ` ${matchNames(rest)} ${rest.length === 1 ? 'has' : 'have'} no ${what}.`;
}

/** Figma 05 and 06 */
function ConflictBanner(props: OverlapBannerProps) {
  const { booking } = props;
  const found = matchesWith('conflict', props);
  const single = booking.matches.length === 1;
  const advice =
    'Approve only if sufficient videographer coverage is available for both matches.';

  if (found.length === 0)
    return (
      <Banner tone="red" icon={alertRedIcon} title="Scheduling conflict">
        {`This request overlaps ${listLabel(props.others)}. ${advice}`}
      </Banner>
    );

  const sentences = found.map(({ match, others }) => {
    const places = others.map((other) => {
      const status =
        single && other.statusLabel
          ? ` (${other.statusLabel.toLowerCase()})`
          : '';
      return `${other.request_number}${status} on ${other.field} at ${other.time_label}`;
    });
    return `Match ${match.match_number} (${matchPlace(match)}) overlaps ${listLabel(places)}.`;
  });
  return (
    <Banner
      tone="red"
      icon={alertRedIcon}
      title={
        found.length === 1
          ? `${matchNames(found.map((f) => f.match))} has a scheduling conflict`
          : `${matchNames(found.map((f) => f.match))} have scheduling conflicts`
      }
    >
      {sentences.join(' ')}
      {single
        ? ' Checked against confirmed bookings and bookings still awaiting a deposit.'
        : restText(booking, found, 'conflict')}{' '}
      {advice}
    </Banner>
  );
}

/** Figma 08 and 08b */
function SameMatchBanner(props: OverlapBannerProps) {
  const { booking } = props;
  const rates = useQuery(pricingQueries.published()).data?.group_rates;
  const found = matchesWith('same_match', props);

  // Only Player Highlights has group rates, and only a rate below the 1 player rate is one.
  const tierOf = (match: BookingMatch) => {
    if (!rates || booking.service_label.includes('Raw')) return null;
    if (!booking.services.includes('player_highlights')) return null;
    if (match.rate_cents >= rates.one_player_cents) return null;
    if (match.rate_cents === rates.two_players_cents) return '2-player rate';
    if (match.rate_cents === rates.three_players_cents) return '3-player rate';
    if (match.rate_cents === rates.four_plus_players_cents)
      return '4–6 player rate';
    return 'group rate';
  };
  const isGroup = found.some(({ match }) => tierOf(match) !== null);
  const ending = isGroup ? 'group rate, not a conflict' : 'not a conflict';

  if (found.length === 0)
    return (
      <Banner
        tone="blue"
        icon={usersIcon}
        title={`Same match as ${listLabel(props.others)} · not a conflict`}
      >
        One videographer covers both.
      </Banner>
    );

  const single = booking.matches.length === 1;
  const sentences = found.map(({ match, others }) => {
    const who = others.map((other) =>
      other.customerName
        ? `${other.customerName} (${other.request_number})`
        : other.request_number,
    );
    const tier = tierOf(match);
    return [
      `${listLabel(who)} ${others.length > 1 ? 'each ' : ''}booked ${single ? 'this match' : `Match ${match.match_number}`} too: ${matchPlace(match)}.`,
      `One videographer covers ${others.length > 1 ? 'all of them' : 'both'}${tier ? `, so each player pays the ${tier} (${money(match.rate_cents)})` : ''}.`,
    ].join(' ');
  });
  const title = single
    ? `Same match as ${listLabel(props.others)}`
    : found
        .map(
          ({ match, others }) =>
            `Match ${match.match_number} is the same match as ${listLabel(others.map((o) => o.request_number))}`,
        )
        .join(', ');
  return (
    <Banner tone="blue" icon={usersIcon} title={`${title} · ${ending}`}>
      {sentences.join(' ')}
      {restText(booking, found, 'overlap')}
    </Banner>
  );
}

/** "Match 1 was marked unavailable (conflict with R-1046). " */
const leftOutText = (matches: BookingMatch[]) =>
  matches
    .filter((match) => match.unavailable)
    .map((match) => {
      const others = match.unavailable?.conflicts_with ?? [];
      const why =
        others.length > 0 ? ` (conflict with ${listLabel(others)})` : '';
      return `Match ${match.match_number} was marked unavailable${why}. `;
    })
    .join('');

/** Figma 09, or 05b when some matches were left out */
function ApprovedBanner({ booking }: { booking: BookingDetail }) {
  const link = booking.deposit_link;
  if (!link || link.is_expired)
    return (
      <Banner
        tone="blue"
        icon={alertBlueIcon}
        title="Approved · the deposit link no longer works"
      >
        Resend the deposit link so {booking.customer_name} can pay the{' '}
        {money(booking.deposit_cents)} deposit.
      </Banner>
    );

  const amount = money(link.amount_cents);
  const emailFailed = link.sent_at
    ? ''
    : 'The email failed: copy the link and send it yourself, or resend it. ';
  // The clock: the time left to pay (Figma 09 – Mobile).
  if (!isPartlyApproved(booking))
    return (
      <Banner
        tone="blue"
        icon={clockIcon}
        title={`Deposit link ${link.sent_at ? 'sent' : 'not emailed'} · ${timeLeft(link.expires_at)}`}
      >
        {booking.approved_at &&
          `Approved ${dateTimeLabel(booking.approved_at)}. `}
        {emailFailed}
        {`The booking becomes Confirmed automatically when Stripe records the ${amount} deposit.`}
      </Banner>
    );

  const created = booking.payment_links.find(
    ({ url }) => url === link.url,
  )?.created_at;
  const hours =
    created &&
    Math.round((Date.parse(link.expires_at) - Date.parse(created)) / 3_600_000);
  const approved = booking.matches.filter((match) => !match.unavailable);
  return (
    <Banner
      tone="blue"
      icon={alertBlueIcon}
      title={
        link.sent_at
          ? `Approved · deposit link sent (${amount})`
          : `Approved · deposit link not emailed (${amount})`
      }
    >
      {`${matchNames(approved)} ${approved.length === 1 ? 'is' : 'are'} approved. `}
      {leftOutText(booking.matches)}
      {emailFailed ||
        (hours
          ? `${booking.customer_name} has ${count(hours, 'hour')} to pay. `
          : '')}
      {`The link expires ${dateTimeLabel(link.expires_at)}.`}
    </Banner>
  );
}

/** Confirmed, and the balance is still due: Figma 13 once the link is out, else 11 and 22i. */
function BalanceDueBanner({ booking }: { booking: BookingDetail }) {
  const link = balanceLinkSent(booking);
  if (!link) return <DepositReceivedBanner booking={booking} />;
  return (
    <Banner
      tone="blue"
      icon={checkBlueIcon}
      title={`Balance link sent · ${money(link.amount_cents)}`}
    >
      {`Sent to ${booking.customer_email} on ${dateTimeLabel(link.sent_at)}. `}
      Mark as paid when Stripe or your bank shows the payment.
    </Banner>
  );
}

function DepositReceivedBanner({ booking }: { booking: BookingDetail }) {
  const payment = booking.payments.find(
    ({ kind, needs_refund }) => kind === 'deposit' && !needs_refund,
  );
  const byStripe = !payment || payment.source === 'stripe';
  const by = byStripe ? 'Stripe' : (payment.recorded_by_name ?? 'an admin');
  const amount = money(
    payment?.amount_cents ??
      booking.pricing.deposit_paid_cents ??
      booking.deposit_cents,
  );
  const paidAt = payment?.paid_at ?? booking.deposit_paid_at;
  const recorded = byStripe
    ? `Stripe recorded the ${amount} deposit`
    : payment.source === 'stripe_check'
      ? `${by} found the ${amount} deposit in Stripe`
      : `${by} recorded the ${amount} deposit (${payment.label})`;
  return (
    <Banner
      tone="green"
      icon={checkIcon}
      title={`Deposit received · confirmed by ${by}`}
    >
      {`${recorded}${paidAt ? ` on ${dateTimeLabel(paidAt)}` : ''}. `}
      {booking.review_stage === 'revisions_done'
        ? `Revisions are done, collect the ${money(booking.balance_cents)} balance now.`
        : `The ${money(booking.balance_cents)} balance is still due.`}
    </Banner>
  );
}

/** Figma 15 */
function PaidInFullBanner({ booking }: { booking: BookingDetail }) {
  const balance = booking.pricing.balance_paid_cents;
  return (
    <Banner
      tone="green"
      icon={checkIcon}
      title={`Paid in full · ${money(booking.total_cents)}`}
    >
      {balance !== null &&
        booking.balance_paid_at &&
        `Balance of ${money(balance)} received ${dateTimeLabel(booking.balance_paid_at)}. `}
      All payments received. Final files ready for delivery.
    </Banner>
  );
}

/** Figma 15b */
function DeliveredBanner({ booking }: { booking: BookingDetail }) {
  return (
    <Banner
      tone="green"
      icon={checkIcon}
      title={
        booking.delivered_at
          ? `Delivered · Final files sent ${dateTimeLabel(booking.delivered_at)}`
          : 'Delivered · Final files sent'
      }
    >
      {isPaidInFull(booking)
        ? `Paid in full (${money(booking.total_cents)}) and the final files are with the customer. Nothing left to do on this booking.`
        : `The final files are with the customer. The ${money(booking.balance_cents)} balance is still due.`}
    </Banner>
  );
}

/** Figma 17 */
function ExpiredBanner({ booking }: { booking: BookingDetail }) {
  const hours = useQuery(pricingQueries.published()).data?.deposits
    .payment_window_hours;
  return (
    <Banner
      tone="grey"
      icon={alertGreyIcon}
      title={`Deposit not paid ${hours ? `within ${count(hours, 'hour')}` : 'in time'}`}
    >
      {booking.approved_at &&
        `Approved ${dateTimeLabel(booking.approved_at)}. `}
      {booking.expired_at &&
        `The link expired ${dateTimeLabel(booking.expired_at)}. `}
      Send a new link if the customer still wants the booking.
    </Banner>
  );
}

/** Figma 22d, 22d1 with the deposit link turned off, and 22d2 when paid in full. */
function CancelledBanner({
  booking,
  cancellation,
}: {
  booking: BookingDetail;
  cancellation: NonNullable<BookingDetail['cancellation']>;
}) {
  // The matches still booked when it was cancelled.
  const freed = booking.matches.filter(isBooked);
  const free =
    freed.length > 0 &&
    `${matchesLabel(freed)} ${freed.length === 1 ? 'is' : 'are'} free again`;
  const { deposit_paid_cents: deposit, balance_paid_cents: balance } =
    booking.pricing;
  const refunded = cancellation.refunded_cents ?? 0;
  const note = cancellation.note ? `: ${cancellation.note}` : '';
  let rest = free ? `${free} for other bookings.` : '';
  if (balance !== null && refunded > 0) {
    const split =
      deposit !== null && refunded === deposit + balance
        ? ` (${money(deposit)} deposit + ${money(balance)} balance)`
        : '';
    rest = `${money(refunded)} refunded in Stripe${split}.${free ? ` ${free}.` : ''}`;
  } else if (booking.approved_at && !booking.deposit_paid_at) {
    rest = `The deposit link is turned off${free ? ` and ${free} for other bookings` : ''}.`;
  }
  return (
    <Banner tone="red" icon={alertRedIcon} title={cancellation.title}>
      {`${dateTimeLabel(cancellation.cancelled_at)} · ${cancellation.reason_label}${note}.`}
      {rest && ` ${rest}`}
    </Banner>
  );
}

const toneClass = {
  red: ['bg-danger-bg', 'text-danger'],
  blue: ['bg-blue-bg', 'text-blue'],
  green: ['bg-green-bg', 'text-green'],
  grey: ['bg-canvas', 'text-ink'],
};

export function Banner({
  tone,
  icon,
  title,
  children,
}: {
  tone: keyof typeof toneClass;
  icon: string;
  title: string;
  children: ReactNode;
}) {
  return (
    <section
      aria-label={title}
      className={cn(
        // On a phone: to 4px from the edges, with taller lines (Figma 11 – Mobile).
        'flex gap-3 rounded-2xl px-4 py-3.5 max-md:-mx-3 max-md:rounded-xl max-md:px-3',
        toneClass[tone][0],
      )}
    >
      <img src={icon} alt="" width={20} height={20} className="self-start" />
      <div className="min-w-0 flex-1">
        <p
          className={cn(
            'text-sm leading-[18px] font-semibold max-md:leading-5',
            toneClass[tone][1],
          )}
        >
          {title}
        </p>
        <p className="mt-[3px] text-[13px] leading-4 text-body max-md:mt-1 max-md:leading-[18px]">
          {children}
        </p>
      </div>
    </section>
  );
}
