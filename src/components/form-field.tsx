import { useId, type ReactNode } from 'react';

/**
 * The 40px input of the pop-ups and drawers. Red when it is marked invalid. A form can set
 * --field-height and --field-label-leading for another size.
 */
export const inputClass =
  'block h-[var(--field-height,40px)] w-full min-w-0 rounded-lg border border-line bg-white px-3 text-sm outline-none placeholder:text-muted focus-visible:border-ink aria-invalid:border-danger aria-invalid:bg-danger-bg';

/** The 18px radio button. */
export const radioClass =
  'size-[18px] shrink-0 cursor-pointer appearance-none rounded-full border border-ink/25 bg-clip-content p-1 outline-none checked:border-[1.5px] checked:border-ink checked:bg-ink forced-colors:appearance-auto';

/** The 16px checkbox: filled when it is checked, without a tick (Figma 22e1). */
export const checkboxClass =
  'size-4 shrink-0 cursor-pointer appearance-none rounded border border-ink/25 outline-none checked:border-ink checked:bg-ink forced-colors:appearance-auto';

/** Goes on the input, so its label and its error are read with it. */
export type ControlProps = {
  id: string;
  'aria-invalid'?: true;
  'aria-describedby'?: string;
};

/** A label, its input and the error under it. */
export function FormField({
  label,
  error,
  invalid = Boolean(error),
  children,
}: {
  label: string;
  error?: string;
  /** Red without a text of its own, such as when a message elsewhere explains it. */
  invalid?: boolean;
  children: (control: ControlProps) => ReactNode;
}) {
  const id = useId();
  const errorId = `${id}-error`;
  return (
    <div className="min-w-0">
      <label
        htmlFor={id}
        className="mb-2 block w-fit text-[13px] leading-[var(--field-label-leading,19px)] font-medium"
      >
        {label}
      </label>
      {children({
        id,
        'aria-invalid': error || invalid ? true : undefined,
        'aria-describedby': error ? errorId : undefined,
      })}
      {error && (
        <p id={errorId} className="mt-1.5 text-[13px] leading-4 text-danger">
          {error}
        </p>
      )}
    </div>
  );
}
