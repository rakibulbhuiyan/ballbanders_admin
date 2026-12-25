import { useSyncExternalStore } from 'react';

// Tailwind's `max-md`: narrower than 768px.
const QUERY = '(width < 48rem)';

function subscribe(onChange: () => void) {
  if (typeof window.matchMedia !== 'function') return () => undefined;
  const media = window.matchMedia(QUERY);
  media.addEventListener('change', onChange);
  return () => media.removeEventListener('change', onChange);
}

const isPhone = () =>
  typeof window.matchMedia === 'function' && window.matchMedia(QUERY).matches;

/**
 * True on a phone. For the screens whose phone layout in Figma is built differently (the
 * three-column tables, the search under the title), not only restyled: CSS cannot move a cell.
 * Without matchMedia (the tests) it is false, so they see the desktop layout.
 */
export const usePhone = () => useSyncExternalStore(subscribe, isPhone);
