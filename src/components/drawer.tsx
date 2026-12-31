import { useEffect, useId, useRef, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import closeIcon from '@/assets/auth/icon-close.svg';
import { compactButtonClass } from '@/components/button';
import { cn } from '@/lib/cn';

/**
 * Figma's panel on the right: a title, a form that scrolls, then Cancel and the action. On a
 * phone it covers the whole screen, or with `phoneSheet` all but the top 40px (Figma 19b – Mobile).
 * Render it only while it is open.
 */
export function Drawer({
  title,
  confirmLabel,
  disabled = false,
  loading,
  formId,
  onClose,
  phoneSheet = false,
  className,
  children,
}: {
  title: string;
  confirmLabel: string;
  /** The action is not possible yet, such as while an image uploads. */
  disabled?: boolean;
  /** The call is running: the panel stays open and cannot be closed. */
  loading: boolean;
  /** The form in the content that the action sends. */
  formId: string;
  onClose: () => void;
  phoneSheet?: boolean;
  /** Sets `--drawer-header` and `--drawer-end` when the design has other sizes. */
  className?: string;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();

  useEffect(() => {
    if (!ref.current?.open) ref.current?.showModal();
    ref.current?.focus();
  }, []);

  return createPortal(
    <dialog
      ref={ref}
      tabIndex={-1}
      aria-labelledby={titleId}
      onCancel={(event) => {
        // A file picker that is dismissed sends "cancel" too, and it bubbles.
        if (event.target === event.currentTarget && loading)
          event.preventDefault();
      }}
      onClose={onClose}
      className={cn(
        'mr-0 ml-auto h-dvh max-h-none w-full max-w-[440px] bg-white text-ink outline-none backdrop:bg-ink/45 open:flex open:flex-col max-md:max-w-none',
        phoneSheet &&
          'max-md:mt-10 max-md:h-[calc(100dvh-40px)] max-md:rounded-t-2xl max-md:[--drawer-end:24px] max-md:[--drawer-header:63px]',
        className,
      )}
    >
      <div
        className={cn(
          'flex h-[var(--drawer-header,61px)] shrink-0 items-center justify-between gap-4 border-b border-line px-6',
          !phoneSheet && 'max-md:px-4',
        )}
      >
        <h2 id={titleId} className="text-lg leading-6 font-semibold">
          {title}
        </h2>
        <button
          type="button"
          aria-label="Close"
          disabled={loading}
          onClick={onClose}
          className="-mr-2 cursor-pointer rounded-full p-2 hover:bg-canvas focus-visible:outline-2 focus-visible:outline-ink disabled:cursor-not-allowed"
        >
          <img src={closeIcon} alt="" width={20} height={20} />
        </button>
      </div>
      <div
        className={cn(
          'min-h-0 flex-1 overflow-x-hidden overflow-y-auto pt-6 pb-[var(--drawer-end,32px)] md:slim-scrollbar md:[scrollbar-gutter:stable] md:pr-2.5 md:pl-6',
          phoneSheet ? 'max-md:px-6' : 'max-md:px-4',
        )}
      >
        {children}
      </div>
      <div
        className={cn(
          'flex shrink-0 justify-end gap-2 border-t border-line px-6 py-4',
          !phoneSheet && 'max-md:px-4',
        )}
      >
        <button
          type="button"
          disabled={loading}
          onClick={onClose}
          className={compactButtonClass.outline}
        >
          Cancel
        </button>
        <button
          type="submit"
          form={formId}
          disabled={disabled || loading}
          aria-busy={loading || undefined}
          className={compactButtonClass.primary}
        >
          {confirmLabel}
        </button>
      </div>
    </dialog>,
    document.body,
  );
}
