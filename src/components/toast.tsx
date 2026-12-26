import {
  createContext,
  use,
  useCallback,
  useEffect,
  useState,
  type ReactNode,
} from 'react';
import checkIcon from '@/assets/auth/icon-check-circle.svg';
import closeIcon from '@/assets/auth/icon-close.svg';
import { cn } from '@/lib/cn';

type Tone = 'success' | 'error';
type Toast = { id: number; message: string; tone: Tone };

const ToastContext = createContext<(message: string, tone?: Tone) => void>(
  () => undefined,
);

/**
 * Shows a toast: `const toast = useToast(); toast('Saved')`, or `toast(message, 'error')`
 * when something failed.
 */
export const useToast = () => use(ToastContext);

const ToastShownContext = createContext(false);

/** Whether a toast is on screen. On a phone the sign-in form moves down under it (Figma 00g – Mobile). */
export const useToastShown = () => use(ToastShownContext);

/**
 * Figma "Toast": lime, bottom centre, 20px from the bottom. On a phone it spans the width, 12px under
 * the 64px top bar (Figma 00g – Mobile); one that needs two lines is 16px from the sides (22f – Mobile).
 * Closes after 4 seconds, or with ✕.
 * The live region is always there so screen readers announce each new message.
 */
export function ToastProvider({ children }: { children: ReactNode }) {
  const [toast, setToast] = useState<Toast | null>(null);
  const show = useCallback(
    (message: string, tone: Tone = 'success') =>
      setToast({ id: Date.now(), message, tone }),
    [],
  );

  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(null), 4000);
    return () => clearTimeout(timer);
  }, [toast]);

  return (
    <ToastContext value={show}>
      <ToastShownContext value={toast !== null}>{children}</ToastShownContext>
      <output
        aria-live="polite"
        // The strip lets clicks through: Pricing's bar is beside the toast.
        className="pointer-events-none fixed inset-x-0 bottom-5 z-50 flex justify-center px-4 max-md:top-[75px] max-md:bottom-auto max-md:px-1.5"
      >
        {toast && (
          <div
            key={toast.id}
            className={cn(
              'pointer-events-auto flex items-center gap-3 rounded-lg py-3 pr-3 pl-4 shadow-sm',
              toast.tone === 'error'
                ? 'border border-danger bg-danger-bg'
                : 'bg-lime',
              // Too long for one line of 292px.
              toast.message.length > 46 && 'max-md:mx-2.5',
            )}
          >
            {toast.tone === 'success' && (
              <img
                src={checkIcon}
                alt=""
                width={18}
                height={18}
                className="shrink-0"
              />
            )}
            <p className="text-[13px] font-medium text-ink max-md:leading-[18px]">
              {toast.message}
            </p>
            <button
              type="button"
              onClick={() => setToast(null)}
              aria-label="Dismiss"
              className="shrink-0 cursor-pointer rounded focus-visible:outline-2 focus-visible:outline-ink"
            >
              <img src={closeIcon} alt="" width={16} height={16} />
            </button>
          </div>
        )}
      </output>
    </ToastContext>
  );
}
