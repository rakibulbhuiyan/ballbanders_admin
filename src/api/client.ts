import createClient from 'openapi-fetch';
import type { paths } from './schema';
import { session, type Tokens } from './session';

const baseUrl = import.meta.env.VITE_API_URL;
if (!baseUrl) {
  throw new Error('VITE_API_URL is not set. Copy .env.example to .env.');
}

/** Typed API client: paths, bodies and responses come from the backend's OpenAPI. */
export const api = createClient<paths>({
  baseUrl,
  // Looked up on each call, so tests can replace fetch.
  fetch: (request) => globalThis.fetch(request),
});

/** Calls that take no access token, and whose 401 means something other than "refresh". */
const PUBLIC_PATHS = new Set([
  '/admin/auth/sign-in',
  '/admin/auth/refresh',
  '/admin/auth/sign-out',
  '/admin/auth/forgot-password',
  '/admin/auth/password-reset/verify',
  '/admin/auth/password-reset',
  '/health',
  '/ready',
]);

// A copy of each request, so it can be sent again after a refresh.
const sent = new Map<string, Request>();

api.use({
  onRequest({ request, schemaPath, id }) {
    if (PUBLIC_PATHS.has(schemaPath)) return request;
    const token = session.accessToken();
    if (token) request.headers.set('Authorization', `Bearer ${token}`);
    sent.set(id, request.clone());
    return request;
  },

  // The session ends after 12 hours without activity, so refresh only when a call
  // returns 401, never on a timer: a timer would keep an idle tab signed in forever.
  async onResponse({ response, id }) {
    const original = sent.get(id);
    sent.delete(id);
    if (response.status !== 401 || !original) return response;
    if (!(await refreshSession())) return response;

    const retry = new Request(original);
    retry.headers.set('Authorization', `Bearer ${session.accessToken()}`);
    return globalThis.fetch(retry);
  },

  onError({ id }) {
    sent.delete(id);
  },
});

let refreshing: Promise<boolean> | null = null;

/**
 * Swaps the refresh token for a new pair. One refresh at a time, across tabs too: a refresh
 * token works once, and sending a used one ends the session (refresh_token_reused).
 */
export function refreshSession(): Promise<boolean> {
  refreshing ??= runRefresh().finally(() => {
    refreshing = null;
  });
  return refreshing;
}

async function runRefresh(): Promise<boolean> {
  const tokenBefore = session.refreshToken();
  if (!tokenBefore) return false;

  const refresh = async () => {
    const current = session.refreshToken();
    if (!current) return false;
    // Another tab refreshed while this one waited for the lock: use its tokens.
    if (current !== tokenBefore) return true;

    try {
      const response = await globalThis.fetch(`${baseUrl}/admin/auth/refresh`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ refresh_token: current }),
      });
      if (response.status === 401) {
        session.clear();
        return false;
      }
      if (!response.ok) return false;
      session.save((await response.json()) as Tokens);
      return true;
    } catch {
      // Offline or the API is down: keep the session and let the call fail.
      return false;
    }
  };

  return navigator.locks
    ? navigator.locks.request('ballbanders-refresh', refresh)
    : refresh();
}

/**
 * Ends the session here and on the server. `ended`: the server ended it (the admin was disabled
 * or the password changed elsewhere), so Sign in comes back to this page; otherwise the admin
 * chose Sign out and the next Sign in opens the dashboard.
 */
export async function signOut({ ended = false }: { ended?: boolean } = {}) {
  const refreshToken = session.refreshToken();
  session.clear({ signedOut: !ended });
  if (refreshToken) {
    await api
      .POST('/admin/auth/sign-out', { body: { refresh_token: refreshToken } })
      .catch(() => undefined);
  }
}
