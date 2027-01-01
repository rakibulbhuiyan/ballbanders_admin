import type { ReactNode } from 'react';
import type { BookingRow, ScheduleMatch, BookingStatus } from '@/api/bookings';
import type { PaymentRow, PaymentStatus } from '@/api/payments';
import { cn } from '@/lib/cn';

const tones = {
  yellow: 'bg-yellow-bg text-maroon',
  blue: 'bg-blue-bg text-blue',
  // 2px lower than the yellow and blue ones on a phone (Figma "Pill / Status").
  green: 'bg-green-bg text-green max-md:py-[5px]',
  purple: 'bg-purple-bg text-purple',
  /** "Link sent": purple, and blue on a phone (Figma 20 – Mobile). */
  link: 'bg-purple-bg text-purple max-md:bg-blue-bg max-md:font-medium max-md:text-blue',
  red: 'bg-danger-bg text-danger',
  gray: 'bg-canvas text-body',
  muted: 'bg-canvas text-muted max-md:py-[5px]',
};
type Tone = keyof typeof tones;

/** Figma "Pill / Status" and "Pill / Payment". */
export function Pill({ tone, children }: { tone: Tone; children: ReactNode }) {
  return (
    <span
      className={cn(
        'inline-flex w-fit shrink-0 rounded-full px-2.5 py-1.5 text-xs leading-4 font-semibold tracking-[-0.06px] whitespace-nowrap',
        tones[tone],
      )}
    >
      {children}
    </span>
  );
}

/** The schedule also tells apart the confirmed bookings that are paid in full. */
type Status = BookingStatus | ScheduleMatch['status'];

const statuses: Record<Status, { label: string; tone: Tone }> = {
  pending_review: { label: 'Pending review', tone: 'yellow' },
  approved: { label: 'Approved', tone: 'blue' },
  confirmed: { label: 'Confirmed', tone: 'green' },
  paid_in_full: { label: 'Paid in full', tone: 'green' },
  delivered: { label: 'Delivered', tone: 'purple' },
  unavailable: { label: 'Unavailable', tone: 'red' },
  expired: { label: 'Expired', tone: 'gray' },
  cancelled: { label: 'Cancelled', tone: 'red' },
};

export function StatusPill({ status }: { status: Status }) {
  const { label, tone } = statuses[status];
  return <Pill tone={tone}>{label}</Pill>;
}

// Deposit due and Balance due as on the Dashboard's Payments to collect.
const paymentTones: Record<PaymentStatus, Tone> = {
  deposit_due: 'blue',
  balance_due: 'yellow',
  link_sent: 'link',
  paid_in_full: 'green',
};

/** "Deposit due", "Balance due", "Link sent" or "Paid in full". */
export function PaymentPill({
  payment,
}: {
  payment: Pick<PaymentRow, 'status' | 'status_label'>;
}) {
  return (
    <Pill tone={paymentTones[payment.status]}>{payment.status_label}</Pill>
  );
}

/**
 * Red "Conflict with R-1045" or blue "Same match as R-1047". `plain`: the words only, as under the
 * status in a phone's table (Figma 02 – Mobile).
 */
export function FlagPill({
  flag,
  plain = false,
}: {
  flag: Pick<BookingRow['flags'][number], 'kind' | 'request_number'>;
  plain?: boolean;
}) {
  const conflict = flag.kind === 'conflict';
  return (
    <span
      className={cn(
        'w-fit text-[10px] leading-3 whitespace-nowrap',
        plain
          ? 'block max-w-full truncate'
          : 'inline-flex rounded-full border px-[7px] py-1.5 font-medium tracking-[-0.05px]',
        conflict ? 'border-danger text-danger' : 'border-blue text-blue',
      )}
    >
      {`${conflict ? 'Conflict with' : 'Same match as'} ${flag.request_number}`}
    </span>
  );
}

/**
 * Red "Group over 6": with other requests, more than 6 players from one team in a match. The
 * request page says which. `plain` as for FlagPill.
 */
export function LargeGroupPill({ plain = false }: { plain?: boolean }) {
  return (
    <span
      className={cn(
        'w-fit border-danger text-[10px] leading-3 whitespace-nowrap text-danger',
        plain
          ? 'block max-w-full truncate'
          : 'inline-flex rounded-full border px-[7px] py-1.5 font-medium tracking-[-0.05px]',
      )}
    >
      Group over 6
    </span>
  );
}
