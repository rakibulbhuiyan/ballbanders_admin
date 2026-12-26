import { useId, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { bookingQueries, type BalanceLinkKind } from '@/api/bookings';
import { errorMessage, fieldErrors } from '@/api/errors';
import { Dialog, DialogRows } from '@/components/dialog';
import { QueryMessage } from '@/components/query-message';
import { cn } from '@/lib/cn';
import { money } from '@/lib/format';
import { usePhone } from '@/lib/use-phone';

const choices: {
  value: BalanceLinkKind;
  label: string;
  bestFor: string;
  text: string;
  /** Figma 12 – Mobile */
  phoneText: string;
}[] = [
  {
    value: 'payment_link',
    label: 'Stripe payment link',
    bestFor: 'Best for parents',
    text: 'A secure page for card, Apple Pay or Google Pay. The link works for 7 days.',
    phoneText: 'Quick card or Apple Pay page. Best for parents.',
  },
  {
    value: 'invoice',
    label: 'Stripe invoice',
    bestFor: 'Best for clubs',
    text: 'An invoice with a PDF, due in 7 days.',
    phoneText:
      'Invoice with PDF, bank transfer and auto reminders. Best for clubs.',
  },
];

/** Emails the balance as a Stripe payment link or a Stripe invoice (Figma 20; 12 on a phone). */
export function SendBalanceLinkDialog({
  id,
  loading,
  error,
  onEdit,
  onConfirm,
  onClose,
}: {
  id: string;
  loading: boolean;
  /** Why it was not sent, such as Stripe not answering. */
  error: Error | null;
  /** Something was changed, so the error no longer applies. */
  onEdit: () => void;
  onConfirm: (sendAs: BalanceLinkKind) => void;
  onClose: () => void;
}) {
  const detail = useQuery(bookingQueries.detail(id));
  const booking = detail.data;
  const phone = usePhone();
  const name = useId();
  const [sendAs, setSendAs] = useState<BalanceLinkKind>('payment_link');

  return (
    <Dialog
      title={
        phone && booking
          ? `Send balance link · ${booking.request_number}`
          : 'Send balance link'
      }
      description={
        phone
          ? 'Send after the review version and any agreed revisions, before the final file.'
          : booking && (
              <>
                {`${booking.customer_name} gets an email at ${booking.customer_email} to pay the rest of `}
                {/* Not "R-" on one line and "1045" on the next. */}
                <span className="whitespace-nowrap">{`${booking.request_number}.`}</span>
              </>
            )
      }
      confirmLabel={
        phone
          ? sendAs === 'invoice'
            ? 'Email invoice'
            : 'Email balance link'
          : sendAs === 'invoice'
            ? 'Send invoice'
            : 'Send link'
      }
      disabled={!booking}
      loading={loading}
      onConfirm={() => onConfirm(sendAs)}
      onClose={onClose}
    >
      {booking ? (
        <>
          <DialogRows
            className="mt-5 rounded-lg bg-canvas p-4"
            rows={
              phone
                ? [
                    ['Total', money(booking.total_cents), 'medium'],
                    [
                      'Deposit paid',
                      `− ${money(booking.deposit_cents)}`,
                      'medium',
                    ],
                    [
                      'Balance to collect',
                      money(booking.balance_cents),
                      'large',
                    ],
                  ]
                : [
                    ['Booking total', money(booking.total_cents)],
                    ['Deposit paid', money(booking.deposit_cents)],
                    ['Balance due', money(booking.balance_cents)],
                  ]
            }
          />
          <fieldset disabled={loading} className="mt-4">
            <legend className="mb-2 text-[13px] leading-[1.4] font-medium max-md:mb-3 max-md:leading-[18px]">
              Send as
            </legend>
            <div className="flex flex-col gap-2">
              {choices.map((choice) => (
                <label
                  key={choice.value}
                  className={cn(
                    'grid cursor-pointer grid-cols-[18px_minmax(0,1fr)] gap-x-3 gap-y-1 rounded-lg border p-4 has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-ink max-md:px-3.5 max-md:py-3',
                    choice.value === sendAs ? 'border-ink' : 'border-line',
                  )}
                >
                  <input
                    type="radio"
                    name={name}
                    checked={choice.value === sendAs}
                    onChange={() => {
                      setSendAs(choice.value);
                      onEdit();
                    }}
                    className={cn(
                      'mt-px size-[18px] accent-ink outline-none',
                      // Figma's empty circle has a light line (12 – Mobile).
                      'max-md:not-checked:appearance-none max-md:not-checked:rounded-full max-md:not-checked:border max-md:not-checked:border-ink/15',
                    )}
                  />
                  <span className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm leading-5 font-semibold max-md:font-medium">
                    {choice.label}
                    {!phone && (
                      <span className="rounded-full bg-canvas px-2 py-0.5 text-[11px] leading-4 font-medium text-body">
                        {choice.bestFor}
                      </span>
                    )}
                  </span>
                  <span className="col-start-2 text-[13px] leading-[1.4] text-body max-md:text-xs max-md:leading-[15px] max-md:text-muted">
                    {phone ? choice.phoneText : choice.text}
                  </span>
                </label>
              ))}
            </div>
          </fieldset>
          {phone && (
            <p className="mt-4 text-xs leading-[15px] text-body">
              {`We’ll create it in Stripe for ${money(booking.balance_cents)} and email it to ${booking.customer_email} with the booking summary.`}
            </p>
          )}
          {error && (
            <p
              role="alert"
              className="mt-4 text-[13px] leading-[1.4] text-danger"
            >
              {Object.values(fieldErrors(error))[0] ?? errorMessage(error)}
            </p>
          )}
        </>
      ) : (
        <QueryMessage query={detail} empty="" />
      )}
    </Dialog>
  );
}
