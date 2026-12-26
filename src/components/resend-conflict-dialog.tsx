import { useQuery } from '@tanstack/react-query';
import { bookingQueries } from '@/api/bookings';
import {
  depositBreakdown,
  LinkNote,
  MatchSummary,
  noteClass,
} from '@/components/approve-dialog';
import { Dialog, DialogRows } from '@/components/dialog';
import { QueryMessage } from '@/components/query-message';
import { listLabel, matchNames, money } from '@/lib/format';

/**
 * A new deposit link for an expired request takes its slot back. This asks first when another
 * booking has that time now (Figma 17a).
 */
export function ResendConflictDialog({
  id,
  loading,
  onConfirm,
  onClose,
}: {
  id: string;
  loading: boolean;
  onConfirm: () => void;
  onClose: () => void;
}) {
  const detail = useQuery(bookingQueries.detail(id));
  const conflicts = useQuery(bookingQueries.expiredConflicts(id));
  const shared = { loading, onConfirm, onClose };
  if (!detail.data || !conflicts.data)
    return (
      <Dialog
        {...shared}
        title="Send new deposit link"
        confirmLabel="Send new link"
        disabled
      >
        <QueryMessage query={detail.data ? conflicts : detail} empty="" />
      </Dialog>
    );

  const booking = detail.data;
  const matches = booking.matches
    .map((match) => ({ ...match, conflicts: conflicts.data[match.id] ?? [] }))
    .filter((match) => match.conflicts.length > 0);
  // Once each: one booking can overlap two matches.
  const others = [
    ...new Map(
      matches.flatMap((m) => m.conflicts).map((o) => [o.match_id, o]),
    ).values(),
  ];
  const places = others.map(
    (other) =>
      `${other.request_number} was approved on ${other.field} at ${other.time_label}`,
  );
  const deposit = money(booking.deposit_cents);
  return (
    <Dialog
      {...shared}
      title={`${matchNames(matches)} now ${matches.length === 1 ? 'has a conflict' : 'have conflicts'}`}
      description={`While ${booking.request_number}’s link was expired, ${listLabel(places)}. Send a new link only if sufficient videographer coverage is available for ${others.length === 1 && matches.length === 1 ? 'both' : 'all'} matches.`}
      confirmLabel={`Send new link ${deposit}`}
    >
      <div className="mt-5 flex flex-col gap-3">
        {matches.map((match) => (
          <div
            key={match.id}
            className="flex items-center gap-3 rounded-lg border border-line px-3.5 py-3"
          >
            <MatchSummary match={match} service={booking.service_label} />
          </div>
        ))}
      </div>
      <DialogRows
        className="mt-4 rounded-lg bg-canvas p-4"
        rows={[
          ['Total', money(booking.total_cents)],
          [`Deposit due now (${depositBreakdown(booking)})`, deposit],
        ]}
      />
      <p className={noteClass}>
        <strong className="font-semibold">Note:</strong>{' '}
        <LinkNote booking={booking} deposit={deposit} isNew />
      </p>
    </Dialog>
  );
}
