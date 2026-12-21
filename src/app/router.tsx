import { createBrowserRouter } from 'react-router';
import { GuestOnly, RequireAuth } from '@/app/guards';
import { AppShell, type Crumb } from '@/components/app-shell';
import { EditBookingDrawer } from '@/components/edit-booking-drawer';
import { NewBookingDrawer } from '@/components/new-booking-drawer';
import { BookingRequestsPage } from '@/pages/booking-requests';
import { ForgotPasswordPage, ResetLinkSentPage } from '@/pages/forgot-password';
import { BookingRequestPage, RequestNumber } from '@/pages/booking-request';
import { EventsPage } from '@/pages/events';
import { HomePage } from '@/pages/home';
import { NotBuiltPage } from '@/pages/not-built';
import { NotFoundPage } from '@/pages/not-found';
import { PaymentsPage } from '@/pages/payments';
import { PricingPage } from '@/pages/pricing';
import { ResetPasswordPage } from '@/pages/reset-password';
import { SchedulePage } from '@/pages/schedule';
import { SettingsPage } from '@/pages/settings';
import { SignInPage } from '@/pages/sign-in';

const crumb = (name: string): Crumb => ({ crumb: name });

/** A screen the menus link to that is not built yet. */
const notBuilt = (path: string, name: string) => ({
  path,
  element: <NotBuiltPage name={name} />,
  handle: crumb(name),
});

export const routes = [
  {
    element: <GuestOnly />,
    children: [
      { path: '/sign-in', element: <SignInPage /> },
      { path: '/forgot-password', element: <ForgotPasswordPage /> },
      { path: '/forgot-password/sent', element: <ResetLinkSentPage /> },
    ],
  },
  // The emailed link (ADMIN_WEB_URL/reset-password?token=…). Works signed in or not.
  { path: '/reset-password', element: <ResetPasswordPage /> },
  {
    element: <RequireAuth />,
    children: [
      {
        path: '/',
        element: <AppShell />,
        // Every breadcrumb starts with Dashboard.
        handle: crumb('Dashboard'),
        children: [
          { index: true, element: <HomePage /> },
          {
            path: 'booking-requests',
            handle: crumb('Booking requests'),
            children: [
              {
                element: <BookingRequestsPage />,
                children: [
                  { index: true, element: null },
                  // A drawer over the list, so the breadcrumb stays (Figma 22e).
                  { path: 'new', element: <NewBookingDrawer /> },
                ],
              },
              {
                path: ':id',
                handle: {
                  crumb: ({ id = '' }) => <RequestNumber id={id} />,
                } satisfies Crumb,
                children: [
                  {
                    element: <BookingRequestPage />,
                    children: [
                      { index: true, element: null },
                      { path: 'edit', element: <EditBookingDrawer /> },
                    ],
                  },
                  // The pop-up of another Figma section.
                  notBuilt('cancel', 'Cancel booking'),
                ],
              },
            ],
          },
          {
            path: 'schedule',
            element: <SchedulePage />,
            handle: crumb('Coverage schedule'),
          },
          { path: 'events', element: <EventsPage />, handle: crumb('Events') },
          {
            path: 'payments',
            element: <PaymentsPage />,
            handle: crumb('Payments'),
          },
          {
            path: 'pricing',
            element: <PricingPage />,
            handle: crumb('Pricing & rules'),
          },
          {
            path: 'settings',
            element: <SettingsPage />,
            handle: crumb('Settings'),
          },
          notBuilt('notifications', 'Notifications'),
        ],
      },
    ],
  },
  { path: '*', element: <NotFoundPage /> },
];

export const router = createBrowserRouter(routes);
