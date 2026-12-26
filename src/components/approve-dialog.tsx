import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  bookingQueries,
  type BookingDetail,
  type BookingMatch,
  type Overlap,
} from '@/api/bookings';
import { pricingQueries } from '@/api/pricing';
import { Dialog, DialogRows } from '@/components/dialog';
import { QueryMessage } from '@/components/query-message';
import { cn } from '@/lib/cn';
import { count, listLabel, matchNames, money } from '@/lib/format';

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
      description={`${conflictText(matches, true)} Conflicts include bookings still awaiting a deposit. Approve only if sufficient videographer coverage is available for both matches.`}
      confirmLabel={`Approve ${deposit}`}
    >
      <div className="mt-4 flex flex-col gap-3 max-md:mt-5">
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
      <p className={noteClass}>
        <strong className="font-semibold">Note:</strong>{' '}
        <LinkNote booking={booking} deposit={deposit} />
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
      description={`${conflictText(matches)} Only approve the matches a videographer can cover. The customer pays only for approved matches.`}
      confirmLabel={`Approve ${count(approving.length, 'match', 'matches')} ${deposit}`}
      disabled={approving.length === 0}
    >
      <div className="mt-4 flex flex-col gap-3 max-md:mt-5">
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
                className={cn(
                  'size-[18px] shrink-0 self-start accent-ink outline-none',
                  // Figma's empty box has a light line (05a – Mobile).
                  'max-md:not-checked:appearance-none max-md:not-checked:rounded max-md:not-checked:border max-md:not-checked:border-ink/15',
                )}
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
      <output className={cn(noteClass, 'block')}>
        <strong className="font-semibold">Note:</strong>{' '}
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

/** On a phone only "Note:" is bold (Figma 05a and 06a – Mobile). */
export const noteClass =
  'mt-4 text-[13px] leading-[1.45] font-semibold max-md:leading-[18px] max-md:font-normal';

/** The rate is per player, the add-on is already for all of them. */
export const matchTotal = (match: BookingMatch) =>
  match.rate_cents * (match.player_count ?? 1) + match.add_on_cents;

const titleClass = 'block text-sm leading-[1.4] font-semibold max-md:leading-5';
const subClass =
  'block text-xs leading-[1.35] max-md:mt-0.5 max-md:leading-[15px]';

export function MatchSummary({
  match,
  service,
}: {
  match: MatchWithConflicts;
  /** Named in place of the video format (Figma 17a). */
  service?: string;
}) {
  const extra = {
    instagram_publication: ' + Ballbandars Instagram Publication',
    instagram_carousel: ' + Instagram Carousel',
  };
  const format = `${match.format_label ?? ''}${match.add_on ? extra[match.add_on] : ''}`;
  return (
    <>
      <span className="min-w-0 flex-1">
        <span className={titleClass}>
          {`Match ${match.match_number} · ${match.day_label}`}
        </span>
        <span className={cn(subClass, 'text-muted')}>
          {[match.time_label, match.field, service ?? format]
            .filter(Boolean)
            .join(' · ')}
        </span>
      </span>
      <span className="shrink-0 text-right">
        <span className={titleClass}>{money(matchTotal(match))}</span>
        {match.conflicts.length > 0 && (
          // On a phone it wraps under "Conflict with", leaving the room to the match (Figma 05a).
          <span className={cn(subClass, 'text-danger max-md:max-w-20')}>
            {`Conflict with ${listLabel(match.conflicts.map((c) => c.request_number))}`}
          </span>
        )}
      </span>
    </>
  );
}

/** "Sofia gets the $150 deposit link by email (48 hours to pay)." */
export function LinkNote({
  booking,
  deposit,
  isNew = false,
}: {
  booking: BookingDetail;
  deposit: string;
  /** It replaces a link that expired (Figma 17a). */
  isNew?: boolean;
}) {
  const hours = useQuery(pricingQueries.published()).data?.deposits
    .payment_window_hours;
  const firstName = booking.customer_name.split(' ')[0];
  return `${firstName} gets ${isNew ? 'a new' : 'the'} ${deposit} deposit link by email${hours ? ` (${count(hours, 'hour')} to pay)` : ''}.${isNew ? ' The previous link stops working.' : ''}`;
}

/** "Match 1 overlaps R-1046 (Field 3 · 2:30 PM)." */
function conflictText(matches: MatchWithConflicts[], withStatus = false) {
  return matches
    .filter((match) => match.conflicts.length > 0)
    .map((match) => {
      const others = match.conflicts.map((other) => {
        const facts = [
          withStatus && other.statusLabel?.toLowerCase(),
          other.field,
          other.time_label,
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
