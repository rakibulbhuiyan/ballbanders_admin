import { createBrowserRouter } from 'react-router';
import { GuestOnly, RequireAuth } from '@/app/guards';
import { AppShell, type Crumb } from '@/components/app-shell';
import { BookingRequestsPage } from '@/pages/booking-requests';
import { ForgotPasswordPage, ResetLinkSentPage } from '@/pages/forgot-password';
import { BookingRequestPage, RequestNumber } from '@/pages/booking-request';
import { EventsPage } from '@/pages/events';
import { HomePage } from '@/pages/home';
import { NotBuiltPage } from '@/pages/not-built';
import { NotFoundPage } from '@/pages/not-found';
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
              { index: true, element: <BookingRequestsPage /> },
              notBuilt('new', 'New booking'),
              {
                path: ':id',
                handle: {
                  crumb: ({ id = '' }) => <RequestNumber id={id} />,
                } satisfies Crumb,
                children: [
                  { index: true, element: <BookingRequestPage /> },
                  // The pop-ups and drawers of other Figma sections.
                  notBuilt('edit', 'Edit booking'),
                  notBuilt('cancel', 'Cancel booking'),
                  notBuilt('send-balance-link', 'Send balance link'),
                  notBuilt('confirm-balance', 'Confirm balance payment'),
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
          notBuilt('payments', 'Payments'),
          notBuilt('pricing', 'Pricing & rules'),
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
