import { useEffect, useId, useRef, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { compactButtonClass } from '@/components/button';
import { cn } from '@/lib/cn';

/**
 * Figma's pop-up: a title, a line of text, the content, then Cancel and the action.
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
      className="m-auto w-[500px] max-w-[calc(100vw-32px)] rounded-2xl bg-white p-6 text-ink outline-none backdrop:bg-ink/45"
    >
      <h2 id={titleId} className="text-xl leading-[1.4] font-semibold">
        {title}
      </h2>
      {description && (
        <p className="mt-1 text-sm leading-[1.3] text-body">{description}</p>
      )}
      {children}
      <div className="mt-8 flex justify-end gap-2">
        <button
          type="button"
          disabled={loading}
          onClick={onClose}
          className={cn(compactButtonClass.outline, 'h-10')}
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
            'h-10',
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
  rows: [label: string, value: string][];
  className?: string;
}) {
  return (
    <dl className={cn('flex flex-col gap-2 text-[13px] leading-4', className)}>
      {rows.map(([label, value]) => (
        <div key={label} className="flex justify-between gap-4">
          <dt className="text-body">{label}</dt>
          <dd className="text-right font-semibold">{value}</dd>
        </div>
      ))}
    </dl>
  );
}
