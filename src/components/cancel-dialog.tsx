import { useState, type FormEvent } from 'react';
import {
  isBooked,
  type BookingDetail,
  type BookingMatch,
  type CancelBody,
  type CancelReason,
  type RefundChoice,
} from '@/api/bookings';
import { errorMessage, fieldErrors } from '@/api/errors';
import { Dialog } from '@/components/dialog';
import { FormField, inputClass, radioClass } from '@/components/form-field';
import { Select } from '@/components/select';
import { cn } from '@/lib/cn';
import { listLabel, matchesLabel, money, parseMoney } from '@/lib/format';

const reasons: { value: CancelReason; label: string }[] = [
  { value: 'customer_request', label: 'Customer request' },
  { value: 'match_changed', label: 'Match cancelled or rescheduled' },
  { value: 'weather', label: 'Weather' },
  { value: 'other', label: 'Other' },
];

const formId = 'cancel-form';

type Shared = {
  loading: boolean;
  /** The last refusal from the API: its field errors show under the fields. */
  error: Error | null;
  onEdit: () => void;
  onConfirm: (body: CancelBody) => void;
  onClose: () => void;
};

/** Figma 22c, 22c1, 22c2 and 22c3, and their Mobile frames: Cancel booking. */
export function CancelBookingDialog({
  booking,
  ...props
}: Shared & { booking: BookingDetail }) {
  const paid = booking.refundable_cents;
  const inFull = booking.balance_paid_at !== null;
  const frees = `frees ${matchesLabel(booking.matches.filter(isBooked))}`;
  const description =
    paid === 0
      ? booking.status === 'approved'
        ? `${booking.customer_name} hasn’t paid the ${money(booking.deposit_cents)} deposit yet. Cancelling turns off the deposit link and ${frees} for other bookings. This can’t be undone.`
        : `No payment was taken. Cancelling ${frees} for other bookings and can’t be undone.`
      : `${booking.customer_name} ${inFull ? `has paid in full (${money(paid)})` : `paid a ${money(paid)} deposit`}. Cancelling ${frees} for other bookings and can’t be undone.`;
  return (
    <CancelForm
      {...props}
      title={`Cancel ${booking.request_number}?`}
      description={description}
      what="booking"
      paid={paid}
      fullLabel={`${inFull ? 'Refund full amount' : 'Refund full deposit'} · ${money(paid)}`}
      customLabel="Partial refund"
      paidFor={inFull ? 'paid in full' : 'deposit paid'}
    />
  );
}

/** Figma 22h: Cancel one match. The others stay booked. */
export function CancelMatchDialog({
  booking,
  match,
  ...props
}: Shared & { booking: BookingDetail; match: BookingMatch }) {
  const others = booking.matches.filter(
    (other) => other.id !== match.id && isBooked(other),
  );
  const stay = `${others.length === 1 ? 'Match' : 'Matches'} ${listLabel(others.map((other) => other.match_number))} ${others.length === 1 ? 'stays' : 'stay'} booked`;
  const paid = match.refundable_cents;
  const inFull = booking.balance_paid_at !== null;
  return (
    <CancelForm
      {...props}
      title={`Cancel Match ${match.match_number} of ${booking.request_number}?`}
      description={`Match ${match.match_number} · ${match.day_label} · ${match.time_label} · ${match.field}. ${stay}${paid > 0 ? ' with their payments' : ''}.`}
      what="match"
      paid={paid}
      fullLabel={`${inFull ? 'Refund this match’s price' : 'Refund this match’s deposit'} · ${money(paid)}`}
      customLabel="Custom amount"
      paidFor={`paid for Match ${match.match_number}`}
    />
  );
}

function CancelForm({
  title,
  description,
  what,
  paid,
  fullLabel,
  customLabel,
  paidFor,
  loading,
  error,
  onEdit,
  onConfirm,
  onClose,
}: Shared & {
  title: string;
  description: string;
  what: 'booking' | 'match';
  /** What can be refunded. 0: no Refund choice. */
  paid: number;
  fullLabel: string;
  customLabel: string;
  /** "deposit paid": the end of "Up to $150 (deposit paid)". */
  paidFor: string;
}) {
  const [refund, setRefund] = useState<RefundChoice>('full');
  const [amount, setAmount] = useState('');
  const [reason, setReason] = useState<CancelReason>('customer_request');
  const [note, setNote] = useState('');
  const [shown, setShown] = useState(false);
  const fromApi = fieldErrors(error);

  const cents = parseMoney(amount);
  const amountError =
    refund !== 'partial'
      ? undefined
      : (fromApi.refund_cents ??
        (!shown
          ? undefined
          : cents === null || cents === 0
            ? 'Enter the refund amount.'
            : cents > paid
              ? `Up to ${money(paid)} (${paidFor}).`
              : undefined));
  const noteError =
    fromApi.note ??
    (shown && reason === 'other' && !note.trim()
      ? 'Add a note. It is required when the reason is Other.'
      : undefined);
  // Not a field: a 409 or a network error.
  const otherError =
    error && Object.keys(fromApi).length === 0 ? errorMessage(error) : null;

  function edit<T>(set: (value: T) => void) {
    return (value: T) => {
      set(value);
      if (error) onEdit();
    };
  }

  function onSubmit(event: FormEvent) {
    event.preventDefault();
    setShown(true);
    const badAmount =
      refund === 'partial' && (cents === null || cents === 0 || cents > paid);
    if (badAmount || (reason === 'other' && !note.trim())) return;
    onConfirm({
      ...(paid > 0 && { refund }),
      ...(paid > 0 && refund === 'partial' && { refund_cents: cents! }),
      reason,
      note: note.trim() || undefined,
    });
  }

  const choices: { value: RefundChoice; label: string }[] = [
    { value: 'none', label: 'No refund' },
    { value: 'full', label: fullLabel },
    { value: 'partial', label: customLabel },
  ];

  return (
    <Dialog
      title={title}
      description={description}
      confirmLabel={what === 'booking' ? 'Cancel booking' : 'Cancel match'}
      cancelLabel={what === 'booking' ? 'Keep booking' : 'Keep match'}
      tone="danger"
      loading={loading}
      formId={formId}
      onClose={onClose}
    >
      <form
        id={formId}
        noValidate
        onSubmit={onSubmit}
        className="max-md:[--field-height:42px] max-md:[--field-label-leading:18px]"
      >
        {paid > 0 && (
          <fieldset className="mt-4 max-md:mt-5">
            <legend className="mb-2 text-[13px] leading-[1.4] font-medium max-md:mb-3">
              Refund *
            </legend>
            <div className="flex flex-col gap-2.5 max-md:gap-3">
              {choices.map(({ value, label }) => (
                <label
                  key={value}
                  className="flex w-fit cursor-pointer items-center gap-2.5 text-sm max-md:gap-2 max-md:leading-5 max-md:font-medium"
                >
                  <input
                    type="radio"
                    name="refund"
                    checked={value === refund}
                    onChange={() => edit(setRefund)(value)}
                    className={radioClass}
                  />
                  {label}
                </label>
              ))}
            </div>
            {refund === 'partial' && (
              <div className="mt-2.5 pl-7 max-md:mt-3 max-md:pl-[26px]">
                <div className="relative">
                  <span className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-sm">
                    $
                  </span>
                  <input
                    aria-label="Refund amount"
                    inputMode="decimal"
                    autoComplete="off"
                    // oxlint-disable-next-line jsx-a11y/no-autofocus
                    autoFocus
                    value={amount}
                    aria-invalid={amountError ? true : undefined}
                    aria-describedby="refund-amount-note"
                    onChange={(event) => edit(setAmount)(event.target.value)}
                    className={cn(inputClass, 'pl-6')}
                  />
                </div>
                <p
                  id="refund-amount-note"
                  className={cn(
                    'mt-1.5 text-xs leading-4',
                    amountError ? 'text-danger' : 'text-muted',
                  )}
                >
                  {amountError ??
                    `Up to ${money(paid)} (${paidFor}). Send the refund in Stripe first.`}
                </p>
              </div>
            )}
          </fieldset>
        )}
        <div className={cn('mt-4', paid === 0 && 'max-md:mt-5')}>
          <FormField label="Reason *" error={fromApi.reason}>
            {(control) => (
              <Select
                {...control}
                phoneRadios
                value={reason}
                options={reasons}
                placeholder="Choose a reason"
                onChange={(value) => edit(setReason)(value as CancelReason)}
              />
            )}
          </FormField>
        </div>
        <label className="mt-4 block text-[13px] leading-[1.4] font-medium">
          {reason === 'other' ? 'Note *' : 'Note (optional)'}
          <textarea
            value={note}
            maxLength={1000}
            placeholder="e.g. Team withdrew from the tournament"
            aria-invalid={noteError ? true : undefined}
            onChange={(event) => edit(setNote)(event.target.value)}
            className="mt-2 block h-[76px] w-full resize-none rounded-lg border border-line px-3 py-2.5 text-sm font-normal outline-none placeholder:text-muted focus-visible:border-ink aria-invalid:border-danger aria-invalid:bg-danger-bg max-md:h-[72px] max-md:placeholder:text-[13px]"
          />
        </label>
        {(noteError || reason === 'other') && (
          <p
            className={cn(
              'mt-1.5 text-xs leading-4 max-md:mt-2',
              noteError ? 'text-danger' : 'text-muted',
            )}
          >
            {noteError ??
              'Required when the reason is Other. Saved to the booking history.'}
          </p>
        )}
        <p className="mt-4 text-[13px] leading-4 text-body max-md:leading-[18px]">
          {paid > 0
            ? 'Send the refund in Stripe first. This only updates the booking record.'
            : 'No payment was taken, so there’s nothing to refund.'}
        </p>
        {otherError && (
          <p role="alert" className="mt-3 text-[13px] leading-4 text-danger">
            {otherError}
          </p>
        )}
      </form>
    </Dialog>
  );
}
