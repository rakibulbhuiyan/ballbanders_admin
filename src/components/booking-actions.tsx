import { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Link } from 'react-router';
import {
  bookingActions,
  bookingsKey,
  confirmDeposit,
  markUnavailable,
  type BookingAction,
  type BookingRow,
  type DirectAction,
} from '@/api/bookings';
import { ApiError, errorMessage } from '@/api/errors';
import { ApproveDialog } from '@/components/approve-dialog';
import { compactButtonClass } from '@/components/button';
import { ConfirmDepositDialog } from '@/components/confirm-deposit-dialog';
import { useToast } from '@/components/toast';
import { UnavailableDialog } from '@/components/unavailable-dialog';

export const actionLabels: Record<BookingAction, string> = {
  view: 'View request',
  approve: 'Approve & send deposit link',
  copy_deposit_link: 'Copy deposit link',
  resend_deposit_link: 'Resend deposit link',
  confirm_deposit: 'Confirm deposit',
  send_balance_link: 'Send balance link',
  resend_balance_link: 'Resend balance link',
  confirm_balance: 'Confirm balance payment',
  mark_unavailable: 'Mark unavailable',
  edit: 'Edit booking',
  cancel: 'Cancel booking',
};

/** The actions that open a screen. The others run here. */
const actionPaths: Partial<Record<BookingAction, string>> = {
  view: '',
  send_balance_link: '/send-balance-link',
  confirm_balance: '/confirm-balance',
  edit: '/edit',
  cancel: '/cancel',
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
  Partial<Pick<BookingRow, 'match_count' | 'flags'>> & {
    deposit_link: { url: string } | null;
  };

/** Runs the actions of a request, with their pop-ups and toasts. Render `dialog`. */
export function useBookingAction(booking: ActionBooking) {
  const { id } = booking;
  const toast = useToast();
  const queryClient = useQueryClient();
  const [open, setOpen] = useState<
    'approve' | 'unavailable' | 'deposit' | null
  >(null);
  const hasConflict = (booking.flags ?? []).some(
    ({ kind }) => kind === 'conflict',
  );

  // A refused payment can be corrected, so its pop-up stays open and shows why. Not on a 404 or
  // 409: then someone else, or Stripe, has changed the request.
  const staysOpen = (error: Error | null) =>
    open === 'deposit' &&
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
    if (action === 'copy_deposit_link') void copyDepositLink();
    else if (action === 'mark_unavailable') setOpen('unavailable');
    else if (action === 'confirm_deposit') {
      mutation.reset();
      setOpen('deposit');
    }
    // Approving a clash double-books the crew, so it is never one click.
    else if (action === 'approve' && hasConflict) setOpen('approve');
    else if (action in bookingActions)
      mutation.mutate(() => bookingActions[action as DirectAction](id));
  }

  const shared = {
    loading: mutation.isPending,
    onClose: () => setOpen(null),
  };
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
    ) : open === 'deposit' ? (
      <ConfirmDepositDialog
        {...shared}
        id={id}
        error={mutation.error}
        onEdit={mutation.reset}
        onConfirm={(body) => mutation.mutate(() => confirmDeposit(id, body))}
      />
    ) : null;

  return { run, isPending: mutation.isPending, dialog };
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
        {actionLabels[action]}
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
        {actionLabels[action]}
      </button>
      {dialog}
    </>
  );
}
