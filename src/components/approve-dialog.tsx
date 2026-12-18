import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  bookingQueries,
  type BookingDetail,
  type BookingMatch,
  type Overlap,
} from '@/api/bookings';
import { Dialog, DialogRows } from '@/components/dialog';
import { QueryMessage } from '@/components/query-message';
import { cn } from '@/lib/cn';
import { count, listLabel, matchNames, money, timeLabel } from '@/lib/format';

type DialogProps = {
  loading: boolean;
  /** Gets the matches to approve, or nothing for all of them. */
  onConfirm: (matchIds?: string[]) => void;
  onClose: () => void;
};

/** Approving a request that clashes with another one. Figma 05a, or 06a with one match. */
export function ApproveDialog({ id, ...props }: DialogProps & { id: string }) {
  const detail = useQuery(bookingQueries.detail(id));
  const overlaps = useQuery({
    ...bookingQueries.overlaps(id, detail.data?.event_id ?? ''),
    enabled: detail.isSuccess,
  });

  if (!detail.data || !overlaps.data)
    return (
      <Dialog
        {...props}
        onConfirm={() => props.onConfirm()}
        title="Approve with a conflict?"
        confirmLabel="Approve"
        disabled
      >
        <QueryMessage query={detail.data ? overlaps : detail} empty="" />
      </Dialog>
    );

  const booking = detail.data;
  const matches = booking.matches.map((match) => ({
    ...match,
    conflicts: (overlaps.data[match.id] ?? []).filter(
      ({ kind }) => kind === 'conflict',
    ),
  }));
  return matches.length === 1 ? (
    <ApproveOne {...props} booking={booking} matches={matches} />
  ) : (
    <ChooseMatches {...props} booking={booking} matches={matches} />
  );
}

type MatchWithConflicts = BookingMatch & { conflicts: Overlap[] };
type ContentProps = DialogProps & {
  booking: BookingDetail;
  matches: MatchWithConflicts[];
};

/** Figma 06a */
function ApproveOne({ booking, matches, ...props }: ContentProps) {
  const deposit = money(booking.deposit_cents);
  return (
    <Dialog
      {...props}
      onConfirm={() => props.onConfirm()}
      title={`Approve ${booking.request_number} with a conflict?`}
      description={`${conflictText(booking, matches, true)} Conflicts include bookings still awaiting a deposit. Approve only if sufficient videographer coverage is available for both matches.`}
      confirmLabel={`Approve ${deposit}`}
    >
      <div className="mt-4 flex flex-col gap-3">
        {matches.map((match) => (
          <div
            key={match.id}
            className="flex items-center gap-3 rounded-lg border border-line px-4 py-3"
          >
            <MatchSummary match={match} />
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
      <p className="mt-4 text-[13px] leading-[1.45] font-semibold">
        Note: <LinkNote booking={booking} deposit={deposit} />
      </p>
    </Dialog>
  );
}

/** Figma 05a. The matches that are not chosen become unavailable. */
function ChooseMatches({ booking, matches, ...props }: ContentProps) {
  const [chosen, setChosen] = useState(() =>
    matches.filter((m) => m.conflicts.length === 0).map((m) => m.id),
  );
  const approving = matches.filter((match) => chosen.includes(match.id));
  const leftOut = matches.filter((match) => !chosen.includes(match.id));

  // The deposit is the same for each player in each match, or for each team match.
  const unitsOf = (list: BookingMatch[]) =>
    list.reduce((sum, match) => sum + (match.player_count ?? 1), 0);
  const units = unitsOf(approving);
  const unitDeposit = booking.deposit_cents / unitsOf(matches);
  const total = approving.reduce((sum, match) => sum + matchTotal(match), 0);
  const deposit = money(units * unitDeposit);

  return (
    <Dialog
      {...props}
      onConfirm={() => props.onConfirm(approving.map((match) => match.id))}
      title="Choose matches to approve"
      description={`${conflictText(booking, matches)} Only approve the matches a videographer can cover. The customer pays only for approved matches.`}
      confirmLabel={`Approve ${count(approving.length, 'match', 'matches')} ${deposit}`}
      disabled={approving.length === 0}
    >
      <div className="mt-4 flex flex-col gap-3">
        {matches.map((match) => {
          const checked = chosen.includes(match.id);
          return (
            <label
              key={match.id}
              className={cn(
                'flex cursor-pointer items-center gap-3 rounded-lg border px-4 py-3 has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-ink',
                checked ? 'border-ink' : 'border-line',
              )}
            >
              <input
                type="checkbox"
                checked={checked}
                onChange={() =>
                  setChosen(
                    checked
                      ? chosen.filter((id) => id !== match.id)
                      : [...chosen, match.id],
                  )
                }
                className="size-[18px] shrink-0 self-start accent-ink outline-none"
              />
              <MatchSummary match={match} />
            </label>
          );
        })}
      </div>
      <DialogRows
        className="mt-4 rounded-lg bg-canvas p-4"
        rows={[
          ['Approving', `${approving.length} of ${matches.length} matches`],
          ['Total', money(total)],
          [`Deposit due now (${units} × ${money(unitDeposit)})`, deposit],
        ]}
      />
      <output className="mt-4 block text-[13px] leading-[1.45] font-semibold">
        Note:{' '}
        {approving.length === 0 ? (
          'Choose at least one match. To decline all of them, close this and mark the request unavailable.'
        ) : (
          <>
            {leftOut.length > 0 &&
              `${matchNames(leftOut)} will be marked unavailable. `}
            <LinkNote booking={booking} deposit={deposit} />
          </>
        )}
      </output>
    </Dialog>
  );
}

/** The rate is per player, the add-on is already for all of them. */
const matchTotal = (match: BookingMatch) =>
  match.rate_cents * (match.player_count ?? 1) + match.add_on_cents;

function MatchSummary({ match }: { match: MatchWithConflicts }) {
  const extra = {
    instagram_publication: ' + Ballbandars Instagram Publication',
    instagram_carousel: ' + Instagram Carousel',
  };
  const format = `${match.format_label ?? ''}${match.add_on ? extra[match.add_on] : ''}`;
  return (
    <>
      <span className="min-w-0 flex-1">
        <span className="block text-sm leading-[1.4] font-semibold">
          {`Match ${match.match_number} · ${match.day_label}`}
        </span>
        <span className="block text-xs leading-[1.35] text-muted">
          {[match.time_label, match.field, format].filter(Boolean).join(' · ')}
        </span>
      </span>
      <span className="shrink-0 text-right">
        <span className="block text-sm leading-[1.4] font-semibold">
          {money(matchTotal(match))}
        </span>
        {match.conflicts.length > 0 && (
          <span className="block text-xs leading-[1.35] text-danger">
            {`Conflict with ${listLabel(match.conflicts.map((c) => c.request_number))}`}
          </span>
        )}
      </span>
    </>
  );
}

/** "Sofia gets the $150 deposit link by email (48 hours to pay)." */
function LinkNote({
  booking,
  deposit,
}: {
  booking: BookingDetail;
  deposit: string;
}) {
  const hours = useQuery(bookingQueries.pricing()).data?.deposits
    .payment_window_hours;
  const firstName = booking.customer_name.split(' ')[0];
  return `${firstName} gets the ${deposit} deposit link by email${hours ? ` (${count(hours, 'hour')} to pay)` : ''}.`;
}

/** "Match 1 overlaps R-1046 (Field 3 · 2:30 PM)." */
function conflictText(
  booking: BookingDetail,
  matches: MatchWithConflicts[],
  withStatus = false,
) {
  return matches
    .filter((match) => match.conflicts.length > 0)
    .map((match) => {
      const others = match.conflicts.map((other) => {
        const facts = [
          withStatus && other.statusLabel?.toLowerCase(),
          other.field,
          timeLabel(other.starts_at, booking.event_time_zone),
        ];
        return `${other.request_number} (${facts.filter(Boolean).join(' · ')})`;
      });
      return `Match ${match.match_number} overlaps ${listLabel(others)}.`;
    })
    .join(' ');
}

/** "2 matches × $150" from the API is "2 × $150" in the design. */
export const depositBreakdown = (booking: BookingDetail) =>
  booking.pricing.deposit_breakdown.replace(/ match(es)?/, '');
