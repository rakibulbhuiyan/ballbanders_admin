import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link } from 'react-router';
import {
  bookingActions,
  bookingQueries,
  bookingsKey,
  cancelBooking,
  cancelMatch,
  confirmBalance,
  confirmDeposit,
  markDelivered,
  markUnavailable,
  sendBalanceLink,
  type BookingAction,
  type BookingRow,
  type DirectAction,
} from '@/api/bookings';
import { ApiError, errorMessage } from '@/api/errors';
import { ApproveDialog } from '@/components/approve-dialog';
import { compactButtonClass } from '@/components/button';
import {
  CancelBookingDialog,
  CancelMatchDialog,
} from '@/components/cancel-dialog';
import { ConfirmPaymentDialog } from '@/components/confirm-payment-dialog';
import { MarkDeliveredDialog } from '@/components/mark-delivered-dialog';
import { ResendConflictDialog } from '@/components/resend-conflict-dialog';
import { SendBalanceLinkDialog } from '@/components/send-balance-link-dialog';
import { useToast } from '@/components/toast';
import { UnavailableDialog } from '@/components/unavailable-dialog';
import { usePhone } from '@/lib/use-phone';

const actionLabels: Record<BookingAction, string> = {
  view: 'View request',
  approve: 'Approve & send deposit link',
  copy_deposit_link: 'Copy deposit link',
  resend_deposit_link: 'Resend deposit link',
  confirm_deposit: 'Confirm deposit',
  send_balance_link: 'Send balance link',
  resend_balance_link: 'Resend balance link',
  confirm_balance: 'Confirm balance payment',
  mark_delivered: 'Mark as delivered',
  mark_unavailable: 'Mark unavailable',
  edit: 'Edit booking',
  cancel: 'Cancel booking',
};

/** The words of an action, for the state of the request. */
export function actionLabel(
  { status, balance_link }: ActionBooking,
  action: BookingAction,
  phone = false,
): string {
  // No link is out, so Stripe has no payment to look up (Figma 11a – Mobile).
  if (phone && action === 'confirm_balance' && balance_link === null)
    return 'Mark balance paid (outside Stripe)';
  // Its old link no longer works (Figma 17c).
  return action === 'resend_deposit_link' && status === 'expired'
    ? 'Send new deposit link'
    : actionLabels[action];
}

/** The actions that open a screen. The others run here. */
const actionPaths: Partial<Record<BookingAction, string>> = {
  view: '',
  edit: '/edit',
};

export function actionPath(id: string, action: BookingAction) {
  const path = actionPaths[action];
  return path === undefined ? undefined : `/booking-requests/${id}${path}`;
}

/** What the actions need to know. List rows and the request page both have it. */
export type ActionBooking = Pick<
  BookingRow,
  'id' | 'request_number' | 'customer_name' | 'actions'
> &
  // The rows of "Payments to collect" know less.
  Partial<
    Pick<
      BookingRow,
      'match_count' | 'flags' | 'status' | 'customer_email' | 'balance_link'
    >
  > & {
    deposit_link: { url: string } | null;
  };

type Dialogs =
  | 'approve'
  | 'unavailable'
  | 'deposit'
  | 'balance'
  | 'send_balance'
  | 'resend'
  | 'delivered'
  | 'cancel'
  | 'cancel_match';

/** The actions that always open a pop-up first. */
const paymentDialogs: Partial<Record<BookingAction, Dialogs>> = {
  confirm_deposit: 'deposit',
  confirm_balance: 'balance',
  send_balance_link: 'send_balance',
};

/** Runs the actions of a request, with their pop-ups and toasts. Render `dialog`. */
export function useBookingAction(booking: ActionBooking) {
  const { id } = booking;
  const phone = usePhone();
  const toast = useToast();
  const queryClient = useQueryClient();
  const [open, setOpen] = useState<Dialogs | null>(null);
  // The match of Cancel match.
  const [matchId, setMatchId] = useState<string | null>(null);
  // The cancel pop-ups need the amounts paid: the request page has them already.
  const detail = useQuery({
    ...bookingQueries.detail(id),
    enabled: open === 'cancel' || open === 'cancel_match',
  }).data;
  const hasConflict = (booking.flags ?? []).some(
    ({ kind }) => kind === 'conflict',
  );

  // A refused payment or a Stripe that did not answer can be tried again, so the pop-up stays
  // open and shows why. Not on a 404 or 409: then someone else, or Stripe, has changed the request.
  // A cancel refused for a field (a refund above what was paid) stays open too.
  const staysOpen = (error: Error | null) =>
    (open === 'deposit' ||
      open === 'balance' ||
      open === 'send_balance' ||
      open === 'cancel' ||
      open === 'cancel_match') &&
    error !== null &&
    !(error instanceof ApiError && [404, 409].includes(error.status));

  const mutation = useMutation({
    mutationFn: (send: () => ReturnType<typeof markUnavailable>) => send(),
    onSuccess: ({ message, email_sent }) =>
      // email_sent false: the action happened but the email failed, and the message says so.
      toast(message, email_sent === false ? 'error' : 'success'),
    onError: (error) => {
      if (!staysOpen(error)) toast(errorMessage(error), 'error');
    },
    // After an error too: on a 409 someone else has changed the request.
    onSettled: (_data, error) => {
      if (!staysOpen(error)) setOpen(null);
      void queryClient.invalidateQueries({ queryKey: bookingsKey });
    },
  });

  // An expired request gave up its slot: a new link is one click only while the slot is free.
  const checkSlot = useMutation({
    mutationFn: () =>
      queryClient.fetchQuery(bookingQueries.expiredConflicts(id)),
    onSuccess: (conflicts) => {
      if (Object.values(conflicts).some((found) => found.length > 0))
        setOpen('resend');
      else mutation.mutate(() => bookingActions.resend_deposit_link(id));
    },
    onError: (error) => toast(errorMessage(error), 'error'),
  });

  async function copyDepositLink() {
    try {
      if (!booking.deposit_link) throw new Error('No deposit link');
      await navigator.clipboard.writeText(booking.deposit_link.url);
      toast('Deposit link copied');
    } catch {
      toast('Could not copy the deposit link. Try again.', 'error');
    }
  }

  function run(action: BookingAction) {
    const opens = paymentDialogs[action];
    if (action === 'copy_deposit_link') void copyDepositLink();
    else if (action === 'mark_unavailable') setOpen('unavailable');
    else if (action === 'mark_delivered') setOpen('delivered');
    else if (action === 'resend_deposit_link' && booking.status === 'expired')
      checkSlot.mutate();
    else if (opens) {
      mutation.reset();
      setOpen(opens);
    } else if (action === 'cancel') {
      mutation.reset();
      setOpen('cancel');
    }
    // Approving a clash double-books the crew, so it is never one click.
    else if (action === 'approve' && hasConflict) setOpen('approve');
    else if (action in bookingActions)
      mutation.mutate(() => bookingActions[action as DirectAction](id));
  }

  /**
   * Figma 22h: the pop-up for one match of this request. Nothing opens it yet: the design has
   * no Cancel match button.
   */
  function cancelOneMatch(forMatch: string) {
    mutation.reset();
    setMatchId(forMatch);
    setOpen('cancel_match');
  }

  const shared = {
    loading: mutation.isPending,
    onClose: () => setOpen(null),
  };
  const match =
    open === 'cancel_match'
      ? detail?.matches.find((m) => m.id === matchId)
      : undefined;
  const dialog =
    open === 'approve' ? (
      <ApproveDialog
        {...shared}
        id={id}
        onConfirm={(matchIds) =>
          mutation.mutate(() => bookingActions.approve(id, matchIds))
        }
      />
    ) : open === 'unavailable' ? (
      <UnavailableDialog
        {...shared}
        requestNumber={booking.request_number}
        customerName={booking.customer_name}
        matchCount={booking.match_count}
        hasConflict={hasConflict}
        onConfirm={(body) => mutation.mutate(() => markUnavailable(id, body))}
      />
    ) : open === 'resend' ? (
      <ResendConflictDialog
        {...shared}
        id={id}
        onConfirm={() =>
          mutation.mutate(() => bookingActions.resend_deposit_link(id))
        }
      />
    ) : open === 'delivered' ? (
      <MarkDeliveredDialog
        {...shared}
        requestNumber={booking.request_number}
        customerName={booking.customer_name}
        customerEmail={booking.customer_email}
        onConfirm={(note) => mutation.mutate(() => markDelivered(id, note))}
      />
    ) : open === 'deposit' || open === 'balance' ? (
      <ConfirmPaymentDialog
        {...shared}
        // A new pop-up, with empty fields, for the other kind.
        key={open}
        id={id}
        kind={open}
        startOutside={
          phone && open === 'balance' && booking.balance_link === null
        }
        error={mutation.error}
        onEdit={mutation.reset}
        onConfirm={(body) =>
          mutation.mutate(() =>
            open === 'deposit'
              ? confirmDeposit(id, body)
              : confirmBalance(id, body),
          )
        }
      />
    ) : open === 'cancel' && detail ? (
      <CancelBookingDialog
        {...shared}
        booking={detail}
        error={mutation.error}
        onEdit={mutation.reset}
        onConfirm={(body) => mutation.mutate(() => cancelBooking(id, body))}
      />
    ) : open === 'cancel_match' && detail && match ? (
      <CancelMatchDialog
        {...shared}
        booking={detail}
        match={match}
        error={mutation.error}
        onEdit={mutation.reset}
        onConfirm={(body) =>
          mutation.mutate(() => cancelMatch(id, match.id, body))
        }
      />
    ) : open === 'send_balance' ? (
      <SendBalanceLinkDialog
        {...shared}
        id={id}
        error={mutation.error}
        onEdit={mutation.reset}
        onConfirm={(sendAs) =>
          mutation.mutate(() => sendBalanceLink(id, sendAs))
        }
      />
    ) : null;

  return {
    run,
    cancelOneMatch,
    isPending: mutation.isPending || checkSlot.isPending,
    dialog,
  };
}

/** The lime button beside the title of the request page. */
export function BookingActionButton({
  booking,
  action,
}: {
  booking: ActionBooking;
  action: BookingAction;
}) {
  const { run, isPending, dialog } = useBookingAction(booking);
  const path = actionPath(booking.id, action);
  if (path)
    return (
      <Link to={path} className={compactButtonClass.primary}>
        {actionLabel(booking, action)}
      </Link>
    );
  return (
    <>
      <button
        type="button"
        disabled={isPending}
        aria-busy={isPending || undefined}
        onClick={() => run(action)}
        className={compactButtonClass.primary}
      >
        {actionLabel(booking, action)}
      </button>
      {dialog}
    </>
  );
}
