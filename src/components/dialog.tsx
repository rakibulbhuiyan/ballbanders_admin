import { useEffect, useId, useRef, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { compactButtonClass } from '@/components/button';
import { cn } from '@/lib/cn';

/**
 * Figma's pop-up: a title, a line of text, the content, then Cancel and the action. On a phone it
 * is a sheet at the bottom of the screen, with taller lines and buttons (Figma 05a – Mobile).
 * Render it only while it is open.
 */
export function Dialog({
  title,
  description,
  confirmLabel,
  cancelLabel = 'Cancel',
  tone = 'primary',
  disabled = false,
  loading,
  formId,
  onConfirm,
  onClose,
  children,
}: {
  title: string;
  description?: ReactNode;
  confirmLabel: string;
  /** The button that closes it: "Keep booking". */
  cancelLabel?: string;
  tone?: 'primary' | 'danger';
  /** The action is not possible yet, such as when nothing is chosen. */
  disabled?: boolean;
  /** The call is running: the pop-up stays open and cannot be closed. */
  loading: boolean;
  /** The form in the content that the action sends, in place of `onConfirm`. Enter works too. */
  formId?: string;
  onConfirm?: () => void;
  onClose: () => void;
  children?: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();

  useEffect(() => {
    if (!ref.current?.open) ref.current?.showModal();
    // Not the first field: that would ring an option nobody chose.
    ref.current?.focus();
  }, []);

  return createPortal(
    <dialog
      ref={ref}
      tabIndex={-1}
      aria-labelledby={titleId}
      onCancel={(event) => {
        if (loading) event.preventDefault();
      }}
      onClose={onClose}
      className="m-auto w-[500px] max-w-[calc(100vw-32px)] rounded-2xl bg-white p-6 text-ink outline-none backdrop:bg-ink/45 max-md:mx-0 max-md:mb-0 max-md:w-full max-md:max-w-none max-md:rounded-b-none"
    >
      <h2
        id={titleId}
        className="text-xl leading-[1.4] font-semibold max-md:leading-[1.2]"
      >
        {title}
      </h2>
      {description && (
        <p className="mt-1 text-sm leading-[1.3] text-body max-md:mt-1.5 max-md:leading-5">
          {description}
        </p>
      )}
      {children}
      <div className="mt-8 flex justify-end gap-2">
        <button
          type="button"
          disabled={loading}
          onClick={onClose}
          className={cn(compactButtonClass.outline, 'h-10 max-md:h-[42px]')}
        >
          {cancelLabel}
        </button>
        <button
          type={formId ? 'submit' : 'button'}
          form={formId}
          disabled={disabled || loading}
          aria-busy={loading || undefined}
          onClick={onConfirm}
          className={cn(
            // Grey, not faded, while it cannot be used yet (Figma 20c).
            tone === 'primary' && disabled
              ? compactButtonClass.idle
              : compactButtonClass[tone],
            'h-10 max-md:h-[42px]',
          )}
        >
          {confirmLabel}
        </button>
      </div>
    </dialog>,
    document.body,
  );
}

/** Lines with a label on the left and its value on the right. */
export function DialogRows({
  rows,
  className,
}: {
  /** `medium`: a lighter value. `large`: the amount that matters (Figma 12 and 14 – Mobile). */
  rows: [label: string, value: string, style?: 'medium' | 'large'][];
  className?: string;
}) {
  return (
    <dl
      className={cn(
        'flex flex-col gap-2 text-[13px] leading-4 max-md:leading-[18px]',
        className,
      )}
    >
      {rows.map(([label, value, style]) => (
        <div key={label} className="flex items-center justify-between gap-4">
          <dt className="text-body">{label}</dt>
          <dd
            className={cn(
              'text-right font-semibold',
              style === 'medium' && 'max-md:font-medium',
              style === 'large' && 'max-md:text-sm max-md:leading-5',
            )}
          >
            {value}
          </dd>
        </div>
      ))}
    </dl>
  );
}
