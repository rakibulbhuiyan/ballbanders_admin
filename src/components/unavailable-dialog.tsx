import { useState } from 'react';
import type { Unavailability } from '@/api/bookings';
import { Dialog } from '@/components/dialog';
import { cn } from '@/lib/cn';

const reasons: { value: Unavailability['reason']; label: string }[] = [
  {
    value: 'videographer_unavailable',
    label: 'Videographer not available at this time',
  },
  { value: 'schedule_clash', label: 'Clashes with another booking' },
  {
    value: 'outside_coverage',
    label: 'Match or event is outside our coverage',
  },
  { value: 'other', label: 'Other reason' },
];

/** Figma 07 */
export function UnavailableDialog({
  requestNumber,
  customerName,
  matchCount,
  hasConflict,
  loading,
  onConfirm,
  onClose,
}: {
  requestNumber: string;
  customerName: string;
  /** Left out when it is not known. */
  matchCount?: number;
  hasConflict: boolean;
  loading: boolean;
  onConfirm: (body: Unavailability) => void;
  onClose: () => void;
}) {
  const [reason, setReason] = useState<Unavailability['reason'] | null>(
    hasConflict ? 'schedule_clash' : null,
  );
  const [note, setNote] = useState('');
  const matches =
    matchCount === undefined
      ? 'Every match is'
      : matchCount === 1
        ? 'The match is'
        : matchCount === 2
          ? 'Both matches are'
          : `All ${matchCount} matches are`;

  return (
    <Dialog
      title={`Mark ${requestNumber} as unavailable?`}
      description={`${matches} declined and no deposit is taken. ${customerName} gets an email with the reason you pick.`}
      confirmLabel="Mark unavailable"
      tone="danger"
      disabled={!reason}
      loading={loading}
      onConfirm={() =>
        reason && onConfirm({ reason, note: note.trim() || undefined })
      }
      onClose={onClose}
    >
      <fieldset className="mt-4 max-md:mt-5">
        <legend className="mb-2 text-[13px] leading-[1.4] font-medium">
          Reason
        </legend>
        <div className="flex flex-col gap-2">
          {reasons.map(({ value, label }) => (
            <label
              key={value}
              className={cn(
                'flex h-[46px] cursor-pointer items-center gap-3 rounded-lg border px-4 text-sm font-medium has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-ink',
                value === reason ? 'border-ink' : 'border-line',
              )}
            >
              <input
                type="radio"
                name="reason"
                checked={value === reason}
                onChange={() => setReason(value)}
                className={cn(
                  'size-[18px] accent-ink outline-none',
                  // Figma's empty circle has a light line (07 – Mobile).
                  'max-md:not-checked:appearance-none max-md:not-checked:rounded-full max-md:not-checked:border max-md:not-checked:border-ink/15',
                )}
              />
              {label}
            </label>
          ))}
        </div>
      </fieldset>
      <label className="mt-4 block text-[13px] leading-[1.4] font-medium">
        Note to customer (optional)
        <textarea
          value={note}
          maxLength={1000}
          placeholder="Write Note..."
          onChange={(event) => setNote(event.target.value)}
          className="mt-2 block h-[76px] w-full resize-none rounded-lg border border-line px-3 py-2.5 text-sm font-normal outline-none placeholder:text-muted focus-visible:border-ink max-md:h-[72px] max-md:text-xs"
        />
      </label>
    </Dialog>
  );
}
