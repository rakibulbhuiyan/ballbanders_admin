import { useId, useState, type FormEvent, type ReactNode } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  bookingQueries,
  bookingsKey,
  checkStripe,
  type BookingDetail,
  type PaymentKind,
  type ReceivedPayment,
  type StripeCheck,
} from '@/api/bookings';
import { errorMessage, fieldErrors } from '@/api/errors';
import alertIcon from '@/assets/admin/icon-alert-red.svg';
import { compactButtonClass } from '@/components/button';
import { Dialog, DialogRows } from '@/components/dialog';
import { inputClass } from '@/components/form-field';
import { QueryMessage } from '@/components/query-message';
import { cn } from '@/lib/cn';
import { dateTimeLabel, money, parseMoney, shortDate } from '@/lib/format';
import { usePhone } from '@/lib/use-phone';

type DialogProps = {
  loading: boolean;
  /** Why the payment was refused. */
  error: Error | null;
  /** Something was changed, so the error no longer applies. */
  onEdit: () => void;
  onConfirm: (body: ReceivedPayment) => void;
  onClose: () => void;
};
type Outside = Extract<ReceivedPayment, { source: 'outside_stripe' }>;

/** The words that differ between the deposit (Figma 10 to 10e) and the balance (Figma 20; 14 on a phone). */
const texts = {
  deposit: {
    title: 'Confirm deposit',
    confirm: 'Confirm booking',
    due: 'Deposit due',
    noun: 'deposit',
    becomes: 'Confirmed',
  },
  balance: {
    title: 'Confirm balance payment',
    confirm: 'Confirm payment',
    due: 'Balance due',
    noun: 'balance',
    becomes: 'Paid in full',
  },
};
type Texts = (typeof texts)[PaymentKind];

const sources: { value: ReceivedPayment['source']; label: string }[] = [
  { value: 'stripe', label: 'Paid via Stripe' },
  { value: 'outside_stripe', label: 'Paid outside Stripe' },
];
const methods: { value: Outside['method']; label: string }[] = [
  { value: 'bank_transfer', label: 'Bank transfer' },
  { value: 'cash', label: 'Cash' },
  { value: 'check', label: 'Check' },
  { value: 'other', label: 'Other' },
];

/** Recording a deposit or a balance by hand. Usually Stripe does it. */
export function ConfirmPaymentDialog({
  id,
  kind,
  startOutside = false,
  ...props
}: DialogProps & {
  id: string;
  kind: PaymentKind;
  /** Opens on Paid outside Stripe. */
  startOutside?: boolean;
}) {
  const detail = useQuery(bookingQueries.detail(id));
  const text = texts[kind];
  if (detail.data)
    return (
      <ConfirmPayment
        {...props}
        kind={kind}
        startOutside={startOutside}
        text={text}
        booking={detail.data}
      />
    );
  return (
    <Dialog
      title={text.title}
      confirmLabel={text.confirm}
      disabled
      loading={false}
      onConfirm={() => undefined}
      onClose={props.onClose}
    >
      <QueryMessage query={detail} empty="" />
    </Dialog>
  );
}

function ConfirmPayment({
  booking,
  kind,
  startOutside,
  text,
  loading,
  error,
  onEdit,
  onConfirm,
  onClose,
}: DialogProps & {
  booking: BookingDetail;
  kind: PaymentKind;
  startOutside: boolean;
  text: Texts;
}) {
  // The balance has its own words on a phone (Figma 14 to 14d – Mobile).
  const phoneBalance = usePhone() && kind === 'balance';
  const queryClient = useQueryClient();
  const sourceName = useId();
  const [source, setSource] = useState<ReceivedPayment['source']>(
    startOutside ? 'outside_stripe' : 'stripe',
  );
  const [reference, setReference] = useState('');
  const check = useMutation({
    mutationFn: (value: string) => checkStripe(booking.id, kind, value),
    // Such as "the deposit is already paid": then the page behind is out of date.
    onError: () => queryClient.invalidateQueries({ queryKey: bookingsKey }),
  });

  const due =
    kind === 'deposit' ? booking.deposit_cents : booking.balance_cents;
  const link = kind === 'deposit' ? booking.deposit_link : booking.balance_link;

  // The day where the match is: the admin's own day can already be tomorrow there.
  const [today] = useState(() =>
    new Intl.DateTimeFormat('en-CA', {
      timeZone: booking.event_time_zone,
    }).format(new Date()),
  );
  const [outside, setOutside] = useState({
    amount: money(due),
    paid_on: today,
    method: methods[0]!.value,
    reference: '',
  });
  const amount = parseMoney(outside.amount);

  const body: ReceivedPayment | null =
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

  return (
    <Dialog
      // "Confirm balance payment · R-1036" (Figma 20c)
      title={`${text.title} · ${booking.request_number}`}
      description={
        phoneBalance && source === 'outside_stripe'
          ? `Use this when ${booking.request_number} paid the balance outside Stripe, for example by bank transfer or cash.`
          : `Stripe normally confirms this by itself. Use this only if ${booking.request_number} still shows “${text.noun} due” after the customer paid.`
      }
      confirmLabel={source === 'stripe' ? text.confirm : 'Record payment'}
      disabled={!body}
      loading={loading}
      onConfirm={() => body && onConfirm(body)}
      onClose={onClose}
    >
      {/* Nothing can be changed while it is being saved. */}
      <fieldset disabled={loading} className="contents">
        <fieldset
          aria-label="How was it paid?"
          className="mt-[18px] grid grid-cols-2 gap-1 rounded-full bg-canvas p-1 max-md:mt-5"
        >
          {sources.map(({ value, label }) => (
            <label
              key={value}
              className={cn(
                'flex h-9 cursor-pointer items-center justify-center rounded-full px-2 text-center text-[13px] leading-4 has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-ink max-md:h-[38px]',
                value === source
                  ? 'bg-ink font-semibold text-white'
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
            [text.due, money(due)],
            [
              'Sent as',
              link
                ? `${link.method_label} · ${link.sent_at ? shortDate(link.sent_at) : 'not emailed'}`
                : 'No link',
              'medium',
            ],
          ]}
        />
        {source === 'stripe' ? (
          <StripeLookup
            text={text}
            phoneBalance={phoneBalance}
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
  text,
  phoneBalance,
  requestNumber,
  reference,
  onChange,
  checking,
  result,
  error,
  onCheck,
}: {
  text: Texts;
  phoneBalance: boolean;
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
          className="block text-[13px] leading-4 font-medium max-md:leading-[18px]"
        >
          Stripe payment ID or invoice number *
        </label>
        <div className="mt-2 flex items-center gap-2">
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
            className={cn(
              compactButtonClass.dark,
              'h-10 w-[136px] max-md:h-[42px]',
            )}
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
          <CheckResult
            text={text}
            phoneBalance={phoneBalance}
            result={result}
            requestNumber={requestNumber}
          />
        ) : (
          <Hint>
            {`${text.confirm} turns on once Stripe finds the full ${text.noun}.`}
          </Hint>
        )}
      </output>
    </>
  );
}

/** The four answers of Stripe. Figma 10a, 10b, 10c and 10e. */
function CheckResult({
  text,
  phoneBalance,
  result: { result, message, payment, expected_cents },
  requestNumber,
}: {
  text: Texts;
  phoneBalance: boolean;
  result: StripeCheck;
  requestNumber: string;
}) {
  if (result === 'found')
    return (
      <>
        <div className="mt-6 rounded-lg bg-green-bg p-4">
          <p className="text-sm leading-[17px] font-semibold text-green max-md:leading-5">
            Payment found in Stripe
          </p>
          {payment && (
            <DialogRows
              className="mt-3"
              rows={[
                [
                  'Amount',
                  `${money(payment.amount_cents)} · matches the ${text.noun}`,
                  'medium',
                ],
                ['Paid', dateTimeLabel(payment.paid_at), 'medium'],
                ...optionalRow('Method', payment.method_label),
                ...optionalRow('Customer', payment.customer_email),
              ]}
            />
          )}
        </div>
        <Hint>
          {`${requestNumber} moves to ${text.becomes}. ${phoneBalance ? 'Final files ready for delivery.' : 'Saved to the booking history with your name and the time.'}`}
        </Hint>
      </>
    );

  if (result === 'amount_mismatch') {
    const paid = payment?.amount_cents ?? 0;
    const missing = expected_cents - paid;
    return (
      <>
        <Problem
          title={`Amount doesn’t match the ${text.noun}`}
          message={message}
        >
          <DialogRows
            className="mt-3"
            rows={[
              ['Paid in Stripe', money(paid), 'medium'],
              missing > 0
                ? ['Still missing', money(missing), 'medium']
                : ['Paid too much', money(-missing), 'medium'],
            ]}
          />
        </Problem>
        {phoneBalance && (
          <Hint>
            {`${text.confirm} stays off until the full ${text.noun} is paid.`}
          </Hint>
        )}
      </>
    );
  }

  const isUsed = result === 'already_used';
  return (
    <>
      <Problem
        title={isUsed ? 'Payment already used' : 'No payment found'}
        message={message}
        roomy={phoneBalance}
      />
      <Hint>
        {isUsed
          ? `${text.confirm} stays off. Check the payment ID, or ask the customer for the receipt for ${requestNumber}.`
          : `${text.confirm} stays off until a matching payment is found.`}
      </Hint>
    </>
  );
}

/** No line for what Stripe does not know. */
const optionalRow = (
  label: string,
  value: string | null,
): [string, string, 'medium'][] => (value ? [[label, value, 'medium']] : []);

function Problem({
  title,
  message,
  roomy = false,
  children,
}: {
  title: string;
  message: string;
  /** The message is not close under the title on a phone (Figma 14b – Mobile). */
  roomy?: boolean;
  children?: ReactNode;
}) {
  return (
    <div className="mt-6 rounded-lg bg-danger-bg p-4">
      <p className="flex items-center gap-2 text-sm leading-[17px] font-semibold text-danger max-md:leading-5">
        <img src={alertIcon} alt="" width={16} height={16} />
        {title}
      </p>
      {children}
      {/* On a phone the message is close under the title (Figma 10b – Mobile). */}
      <p
        className={cn(
          'mt-3 text-[13px] leading-4 text-body max-md:leading-[18px]',
          !children && !roomy && 'max-md:mt-1.5',
        )}
      >
        {message}
      </p>
    </div>
  );
}

// The browser draws Inter a little wider than Figma: a hair tighter, so a line that fits in
// Figma (14 – Mobile) does not break on a phone.
const Hint = ({ children }: { children: ReactNode }) => (
  <p className="mt-4 text-xs leading-[15px] text-body max-md:tracking-[-0.005em]">
    {children}
  </p>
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
      <div className="mt-4 grid grid-cols-2 gap-x-3 gap-y-4 max-md:[--field-height:42px]">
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
        // On a phone the label line and the field are taller (Figma 14d – Mobile).
        'block text-[13px] leading-4 font-medium max-md:leading-[18px]',
        wide && 'col-span-2',
      )}
    >
      {label}
      <span className="relative mt-2 block font-normal">{children}</span>
    </label>
  );
}
