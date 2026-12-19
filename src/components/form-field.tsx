import { useId, type ReactNode } from 'react';

/** The 40px input of the pop-ups and drawers. Red when it is marked invalid. */
export const inputClass =
  'block h-10 w-full min-w-0 rounded-lg border border-line bg-white px-3 text-sm outline-none placeholder:text-muted focus-visible:border-ink aria-invalid:border-danger aria-invalid:bg-danger-bg';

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
  children,
}: {
  label: string;
  error?: string;
  children: (control: ControlProps) => ReactNode;
}) {
  const id = useId();
  const errorId = `${id}-error`;
  return (
    <div className="min-w-0">
      <label
        htmlFor={id}
        className="mb-2 block w-fit text-[13px] leading-[19px] font-medium"
      >
        {label}
      </label>
      {children({
        id,
        'aria-invalid': error ? true : undefined,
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
