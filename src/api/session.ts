/**
 * The signed-in admin's tokens, kept in localStorage so every tab shares one session.
 * The access token lives 15 minutes; the refresh token keeps the session going while the
 * admin works (backend docs/modules/auth.md, "Tokens and sessions").
 */
const ACCESS_KEY = 'ballbanders.access_token';
const REFRESH_KEY = 'ballbanders.refresh_token';

export type Tokens = { access_token: string; refresh_token: string };

const listeners = new Set<() => void>();
const emit = () => listeners.forEach((listener) => listener());

// The admin chose Sign out in this tab, so the next Sign in opens the dashboard rather than the
// page they left. Kept in memory: a link opened later, such as one in an alert email, still
// comes back to its page after Sign in.
let signedOutHere = false;

export const session = {
  accessToken: () => localStorage.getItem(ACCESS_KEY),
  refreshToken: () => localStorage.getItem(REFRESH_KEY),
  isSignedIn: () => localStorage.getItem(REFRESH_KEY) !== null,
  /** True after the admin's own Sign out in this tab, until the next sign in. */
  signedOutHere: () => signedOutHere,

  save(tokens: Tokens) {
    signedOutHere = false;
    localStorage.setItem(ACCESS_KEY, tokens.access_token);
    localStorage.setItem(REFRESH_KEY, tokens.refresh_token);
    emit();
  },

  /** `signedOut`: the admin chose Sign out, as opposed to a session that ended. */
  clear({ signedOut = false }: { signedOut?: boolean } = {}) {
    signedOutHere = signedOut;
    localStorage.removeItem(ACCESS_KEY);
    localStorage.removeItem(REFRESH_KEY);
    emit();
  },

  /** For useSyncExternalStore. Also fires when another tab signs in or out. */
  subscribe(listener: () => void) {
    listeners.add(listener);
    return () => {
      listeners.delete(listener);
    };
  },
};

window.addEventListener('storage', (event) => {
  if (
    event.key === null ||
    event.key === ACCESS_KEY ||
    event.key === REFRESH_KEY
  ) {
    emit();
  }
});
