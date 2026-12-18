import { useId, useState, type FormEvent, type ReactNode } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  bookingQueries,
  bookingsKey,
  checkDeposit,
  type BookingDetail,
  type DepositPayment,
  type StripeCheck,
} from '@/api/bookings';
import { errorMessage, fieldErrors } from '@/api/errors';
import alertIcon from '@/assets/admin/icon-alert-red.svg';
import { compactButtonClass } from '@/components/button';
import { Dialog, DialogRows } from '@/components/dialog';
import { QueryMessage } from '@/components/query-message';
import { cn } from '@/lib/cn';
import { dateTimeLabel, money, parseMoney, shortDate } from '@/lib/format';

type DialogProps = {
  loading: boolean;
  /** Why the payment was refused. */
  error: Error | null;
  /** Something was changed, so the error no longer applies. */
  onEdit: () => void;
  onConfirm: (body: DepositPayment) => void;
  onClose: () => void;
};
type Outside = Extract<DepositPayment, { source: 'outside_stripe' }>;

const text = {
  title: 'Confirm deposit',
  description:
    'Use this when Stripe received the payment but this booking didn’t update, or when the customer paid outside Stripe.',
};
const sources: { value: DepositPayment['source']; label: string }[] = [
  { value: 'stripe', label: 'Paid Stripe' },
  { value: 'outside_stripe', label: 'Paid outside Stripe' },
];
const methods: { value: Outside['method']; label: string }[] = [
  { value: 'bank_transfer', label: 'Bank transfer' },
  { value: 'cash', label: 'Cash' },
  { value: 'check', label: 'Check' },
  { value: 'other', label: 'Other' },
];
const inputClass =
  'block h-10 w-full min-w-0 rounded-lg border border-line bg-white px-3 text-sm outline-none placeholder:text-muted focus-visible:border-ink';

/** Confirming a booking by hand. Usually Stripe does it. Figma 10 to 10e. */
export function ConfirmDepositDialog({
  id,
  ...props
}: DialogProps & { id: string }) {
  const detail = useQuery(bookingQueries.detail(id));
  if (detail.data) return <ConfirmDeposit {...props} booking={detail.data} />;
  return (
    <Dialog
      {...text}
      confirmLabel="Confirm booking"
      disabled
      loading={false}
      onConfirm={() => undefined}
      onClose={props.onClose}
    >
      <QueryMessage query={detail} empty="" />
    </Dialog>
  );
}

function ConfirmDeposit({
  booking,
  loading,
  error,
  onEdit,
  onConfirm,
  onClose,
}: DialogProps & { booking: BookingDetail }) {
  const queryClient = useQueryClient();
  const sourceName = useId();
  const [source, setSource] = useState<DepositPayment['source']>('stripe');
  const [reference, setReference] = useState('');
  const check = useMutation({
    mutationFn: (value: string) => checkDeposit(booking.id, value),
    // Such as "the deposit is already paid": then the page behind is out of date.
    onError: () => queryClient.invalidateQueries({ queryKey: bookingsKey }),
  });

  // The day where the match is: the admin's own day can already be tomorrow there.
  const [today] = useState(() =>
    new Intl.DateTimeFormat('en-CA', {
      timeZone: booking.event_time_zone,
    }).format(new Date()),
  );
  const [outside, setOutside] = useState({
    amount: money(booking.deposit_cents),
    paid_on: today,
    method: methods[0]!.value,
    reference: '',
  });
  const amount = parseMoney(outside.amount);

  const body: DepositPayment | null =
    source === 'stripe'
      ? check.data?.can_confirm
        ? { source, reference: check.variables }
        : null
      : amount && outside.paid_on
        ? {
            source,
            amount_cents: amount,
            paid_on: outside.paid_on,
            method: outside.method,
            reference: outside.reference.trim() || undefined,
          }
        : null;

  const link = booking.deposit_link;
  return (
    <Dialog
      {...text}
      confirmLabel={source === 'stripe' ? 'Confirm booking' : 'Record payment'}
      disabled={!body}
      loading={loading}
      onConfirm={() => body && onConfirm(body)}
      onClose={onClose}
    >
      {/* Nothing can be changed while it is being saved. */}
      <fieldset disabled={loading} className="contents">
        <fieldset
          aria-label="How was it paid?"
          className="mt-[18px] grid grid-cols-2 gap-1 rounded-lg bg-canvas p-1"
        >
          {sources.map(({ value, label }) => (
            <label
              key={value}
              className={cn(
                'flex h-9 cursor-pointer items-center justify-center rounded-md px-2 text-center text-[13px] leading-4 has-focus-visible:outline-2 has-focus-visible:outline-ink',
                value === source
                  ? 'bg-white font-semibold shadow-xs'
                  : 'font-medium text-body',
              )}
            >
              <input
                type="radio"
                name={sourceName}
                checked={value === source}
                onChange={() => {
                  setSource(value);
                  onEdit();
                }}
                className="sr-only"
              />
              {label}
            </label>
          ))}
        </fieldset>
        <DialogRows
          className="mt-5 rounded-lg bg-canvas p-4"
          rows={[
            ['Deposit due', money(booking.deposit_cents)],
            [
              'Sent as',
              link
                ? `${link.method_label} · ${link.sent_at ? shortDate(link.sent_at) : 'not emailed'}`
                : 'No link',
            ],
          ]}
        />
        {source === 'stripe' ? (
          <StripeLookup
            requestNumber={booking.request_number}
            reference={reference}
            onChange={(value) => {
              setReference(value);
              check.reset();
              onEdit();
            }}
            checking={check.isPending}
            result={check.data}
            error={
              check.error &&
              (fieldErrors(check.error).reference ?? errorMessage(check.error))
            }
            onCheck={() => {
              check.mutate(reference.trim());
              onEdit();
            }}
          />
        ) : (
          <OutsideForm
            value={outside}
            maxDate={today}
            onChange={(change) => {
              setOutside({ ...outside, ...change });
              onEdit();
            }}
          />
        )}
      </fieldset>
      {error && (
        <p role="alert" className="mt-4 text-[13px] leading-[1.4] text-danger">
          {Object.values(fieldErrors(error))[0] ?? errorMessage(error)}
        </p>
      )}
    </Dialog>
  );
}

function StripeLookup({
  requestNumber,
  reference,
  onChange,
  checking,
  result,
  error,
  onCheck,
}: {
  requestNumber: string;
  reference: string;
  onChange: (reference: string) => void;
  checking: boolean;
  result?: StripeCheck;
  /** The check itself failed, such as when Stripe cannot be reached. */
  error: string | null;
  onCheck: () => void;
}) {
  const inputId = useId();

  function onSubmit(event: FormEvent) {
    event.preventDefault();
    if (!checking) onCheck();
  }

  return (
    <>
      <form onSubmit={onSubmit} className="mt-4">
        <label
          htmlFor={inputId}
          className="block text-[13px] leading-4 font-medium"
        >
          Stripe payment ID or invoice number *
        </label>
        <div className="mt-2 flex gap-2">
          <input
            id={inputId}
            required
            maxLength={255}
            autoComplete="off"
            spellCheck={false}
            placeholder="e.g. pi_3Q…"
            value={reference}
            onChange={(event) => onChange(event.target.value)}
            className={inputClass}
          />
          <button
            type="submit"
            disabled={checking}
            aria-busy={checking || undefined}
            className={cn(compactButtonClass.outline, 'h-10 w-[136px]')}
          >
            Check in Stripe
          </button>
        </div>
      </form>
      {/* Always there, so screen readers announce the answer. */}
      <output className="block">
        {error ? (
          <p className="mt-4 text-[13px] leading-[1.4] text-danger">{error}</p>
        ) : result ? (
          <CheckResult result={result} requestNumber={requestNumber} />
        ) : (
          <Hint>
            Confirm booking turns on once Stripe finds the full deposit.
          </Hint>
        )}
      </output>
    </>
  );
}

/** The four answers of Stripe. Figma 10a, 10b, 10c and 10e. */
function CheckResult({
  result: { result, message, payment, expected_cents },
  requestNumber,
}: {
  result: StripeCheck;
  requestNumber: string;
}) {
  if (result === 'found')
    return (
      <>
        <div className="mt-6 rounded-lg bg-green-bg p-4">
          <p className="text-sm leading-[17px] font-semibold text-green">
            Payment found in Stripe
          </p>
          {payment && (
            <DialogRows
              className="mt-3"
              rows={[
                [
                  'Amount',
                  `${money(payment.amount_cents)} · matches the deposit`,
                ],
                ['Paid', dateTimeLabel(payment.paid_at)],
                ...optionalRow('Method', payment.method_label),
                ...optionalRow('Customer', payment.customer_email),
              ]}
            />
          )}
        </div>
        <Hint>
          {requestNumber} moves to Confirmed. Saved to the booking history with
          your name and the time.
        </Hint>
      </>
    );

  if (result === 'amount_mismatch') {
    const paid = payment?.amount_cents ?? 0;
    const missing = expected_cents - paid;
    return (
      <Problem title="Amount doesn’t match the deposit" message={message}>
        <DialogRows
          className="mt-3"
          rows={[
            ['Paid in Stripe', money(paid)],
            missing > 0
              ? ['Still missing', money(missing)]
              : ['Paid too much', money(-missing)],
          ]}
        />
      </Problem>
    );
  }

  const isUsed = result === 'already_used';
  return (
    <>
      <Problem
        title={isUsed ? 'Payment already used' : 'No payment found'}
        message={message}
      />
      <Hint>
        {isUsed
          ? `Confirm booking stays off. Check the payment ID, or ask the customer for the receipt for ${requestNumber}.`
          : 'Confirm booking stays off until a matching payment is found.'}
      </Hint>
    </>
  );
}

/** No line for what Stripe does not know. */
const optionalRow = (
  label: string,
  value: string | null,
): [string, string][] => (value ? [[label, value]] : []);

function Problem({
  title,
  message,
  children,
}: {
  title: string;
  message: string;
  children?: ReactNode;
}) {
  return (
    <div className="mt-6 rounded-lg bg-danger-bg p-4">
      <p className="flex items-center gap-2 text-sm leading-[17px] font-semibold text-danger">
        <img src={alertIcon} alt="" width={16} height={16} />
        {title}
      </p>
      {children}
      <p className="mt-3 text-[13px] leading-4 text-body">{message}</p>
    </div>
  );
}

const Hint = ({ children }: { children: ReactNode }) => (
  <p className="mt-4 text-xs leading-[15px] text-body">{children}</p>
);

type OutsideValue = {
  /** As typed: "$100". */
  amount: string;
  paid_on: string;
  method: Outside['method'];
  reference: string;
};

/** Figma 10d */
function OutsideForm({
  value,
  maxDate,
  onChange,
}: {
  value: OutsideValue;
  maxDate: string;
  onChange: (change: Partial<OutsideValue>) => void;
}) {
  return (
    <>
      <div className="mt-4 grid gap-x-3 gap-y-4 sm:grid-cols-2">
        <Field label="Amount received *">
          <input
            inputMode="decimal"
            value={value.amount}
            onChange={(event) => onChange({ amount: event.target.value })}
            className={inputClass}
          />
        </Field>
        <Field label="Date received *">
          <input
            type="date"
            max={maxDate}
            value={value.paid_on}
            onChange={(event) => onChange({ paid_on: event.target.value })}
            className={inputClass}
          />
        </Field>
        <Field label="Method *" wide>
          <select
            value={value.method}
            onChange={(event) =>
              onChange({ method: event.target.value as Outside['method'] })
            }
            className={cn(inputClass, 'cursor-pointer appearance-none')}
          >
            {methods.map((method) => (
              <option key={method.value} value={method.value}>
                {method.label}
              </option>
            ))}
          </select>
          <span
            aria-hidden
            className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 text-xs"
          >
            ▾
          </span>
        </Field>
        <Field label="Reference (optional)" wide>
          <input
            maxLength={200}
            placeholder="e.g. bank, Zelle or Venmo reference"
            value={value.reference}
            onChange={(event) => onChange({ reference: event.target.value })}
            className={inputClass}
          />
        </Field>
      </div>
      <Hint>
        Recorded in Ballbandars only. This payment won’t show in Stripe.
      </Hint>
    </>
  );
}

function Field({
  label,
  wide = false,
  children,
}: {
  label: string;
  /** Takes the whole row. */
  wide?: boolean;
  children: ReactNode;
}) {
  return (
    <label
      className={cn(
        'block text-[13px] leading-4 font-medium',
        wide && 'sm:col-span-2',
      )}
    >
      {label}
      <span className="relative mt-2 block font-normal">{children}</span>
    </label>
  );
}
