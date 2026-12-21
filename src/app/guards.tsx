import { useSyncExternalStore } from 'react';
import { Navigate, Outlet, useLocation } from 'react-router';
import { session } from '@/api/session';

const useSignedIn = () =>
  useSyncExternalStore(session.subscribe, session.isSignedIn);

/**
 * Pages for a signed-in admin. Without a session, go to Sign in and come back after; after the
 * admin's own Sign out, the next Sign in opens the dashboard.
 */
export function RequireAuth() {
  const location = useLocation();
  if (!useSignedIn()) {
    return (
      <Navigate
        to="/sign-in"
        replace
        state={
          session.signedOutHere()
            ? undefined
            : { from: location.pathname + location.search }
        }
      />
    );
  }
  return <Outlet />;
}

/**
 * Sign in and Forgot password: a signed-in admin goes straight to the app, back to the page
 * that sent them to Sign in when there was one.
 */
export function GuestOnly() {
  const location = useLocation();
  const from = (location.state as { from?: string } | null)?.from ?? '/';
  return useSignedIn() ? <Navigate to={from} replace /> : <Outlet />;
}
