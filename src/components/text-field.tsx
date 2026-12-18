import {
  useId,
  useState,
  type InputHTMLAttributes,
  type ReactNode,
} from 'react';
import eyeIcon from '@/assets/auth/icon-eye.svg';
import eyeOffIcon from '@/assets/auth/icon-eye-off.svg';
import { cn } from '@/lib/cn';

type TextFieldProps = Omit<
  InputHTMLAttributes<HTMLInputElement>,
  'className'
> & {
  label: string;
  /** Shown in red under the input, which turns red too (Figma 00c). */
  error?: string;
  /** Sits at the right of the label row, such as "Forgot password?". */
  action?: ReactNode;
  /** A grey line under the input. An error takes its place. */
  hint?: string;
  /** The lower input of a pop-up (Figma 23b). */
  compact?: boolean;
};

/**
 * Figma "Field": label row, a 48px input and an optional hint or error. A password field gets the
 * eye button that shows and hides it (Figma 00 and 00b).
 */
export function TextField({
  label,
  error,
  action,
  hint,
  compact = false,
  id,
  type = 'text',
  ...props
}: TextFieldProps) {
  const generatedId = useId();
  const inputId = id ?? generatedId;
  const note = error ?? hint;
  const noteId = `${inputId}-note`;
  const isPassword = type === 'password';
  const [shown, setShown] = useState(false);

  return (
    <div className="flex w-full flex-col gap-2">
      <div className="flex items-center justify-between text-sm leading-[1.4] font-medium">
        <label htmlFor={inputId} className="text-body">
          {label}
        </label>
        {action}
      </div>
      <div className="relative">
        <input
          {...props}
          id={inputId}
          type={isPassword && shown ? 'text' : type}
          aria-invalid={error ? true : undefined}
          aria-describedby={note ? noteId : undefined}
          className={cn(
            'w-full rounded-lg border px-4 text-sm font-semibold text-ink outline-none placeholder:font-normal placeholder:text-muted focus-visible:border-ink',
            compact ? 'h-11' : 'h-12',
            isPassword && 'pr-12',
            error
              ? 'border-danger bg-danger-bg focus-visible:border-danger'
              : 'border-line bg-white',
          )}
        />
        {isPassword && (
          <button
            type="button"
            onClick={() => setShown((value) => !value)}
            aria-label={shown ? 'Hide password' : 'Show password'}
            aria-controls={inputId}
            className="absolute top-1/2 right-4 size-5 -translate-y-1/2 cursor-pointer rounded focus-visible:outline-2 focus-visible:outline-ink"
          >
            <img
              src={shown ? eyeOffIcon : eyeIcon}
              alt=""
              width={20}
              height={20}
            />
          </button>
        )}
      </div>
      {note && (
        <p
          id={noteId}
          className={cn(
            'text-[13px]',
            compact ? 'leading-4' : 'leading-[1.4]',
            error ? 'text-danger' : 'text-muted',
          )}
        >
          {note}
        </p>
      )}
    </div>
  );
}
