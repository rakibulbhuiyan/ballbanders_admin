import type { BookingAction } from '@/api/bookings';
import { ActionMenu } from '@/components/action-menu';
import {
  actionLabel,
  actionPath,
  useBookingAction,
  type ActionBooking,
} from '@/components/booking-actions';

import { usePhone } from '@/lib/use-phone';

/** The ⋯ button of a request and its menu (Figma 03, 04, 04c and 05c). */
export function BookingMenu({
  booking,
  actions = booking.actions,
  variant,
}: {
  booking: ActionBooking;
  /** Which actions to list. Left out: all that are allowed. */
  actions?: BookingAction[];
  /** `page`: the white circle beside the title of the request page. */
  variant?: 'row' | 'page';
}) {
  const phone = usePhone();
  const { run, isPending, dialog } = useBookingAction(booking);
  // Only the last resort is red: Cancel booking, or Mark unavailable where there is no Cancel.
  // An expired request has neither in red (17c).
  const danger = actions.includes('cancel')
    ? 'cancel'
    : booking.status === 'expired'
      ? undefined
      : 'mark_unavailable';

  return (
    <>
      <ActionMenu
        label={`Actions for ${booking.request_number}`}
        variant={variant}
        disabled={isPending}
        items={actions.map((action) => {
          const path = actionPath(booking.id, action);
          return {
            label: actionLabel(booking, action, phone),
            danger: action === danger,
            divided: action === 'mark_unavailable' && action === danger,
            ...(path ? { to: path } : { onSelect: () => run(action) }),
          };
        })}
      />
      {dialog}
    </>
  );
}
