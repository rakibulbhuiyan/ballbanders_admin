import type { ButtonHTMLAttributes } from 'react';
import { cn } from '@/lib/cn';

/** Figma "Admin / Button", Primary: the lime pill. Also used on links that look like it. */
export const primaryButtonClass =
  'flex h-12 w-full cursor-pointer items-center justify-center rounded-full bg-lime px-5 py-3 text-[13px] font-semibold text-ink transition hover:brightness-95 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink disabled:cursor-not-allowed disabled:opacity-60';

const pillClass =
  'inline-flex shrink-0 cursor-pointer items-center justify-center rounded-full text-[13px] whitespace-nowrap transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink disabled:cursor-not-allowed';
const compactClass = `${pillClass} disabled:opacity-60`;
const mediumClass = `${compactClass} px-5 py-2.5 leading-4 font-semibold`;
const largeClass = `${compactClass} h-11 px-6 font-semibold`;

/** The small buttons in page headers, cards and pop-ups. For buttons and links. */
export const compactButtonClass = {
  /** "+ New booking" */
  primary: `${mediumClass} bg-lime text-ink hover:brightness-95`,
  /** "Export CSV" */
  outline: `${mediumClass} border border-ink/12 bg-white text-ink hover:bg-canvas`,
  danger: `${mediumClass} bg-danger text-white hover:brightness-95`,
  /** "Open Stripe dashboard" */
  soft: `${mediumClass} bg-canvas text-ink hover:brightness-95`,
  /** "View all" */
  small: `${compactClass} border border-line px-3 py-1.5 leading-[1.4] font-medium text-ink hover:bg-canvas`,
  /** "Change password" */
  largeOutline: `${largeClass} border border-ink/12 text-ink hover:bg-white`,
  /** "Sign out" */
  largeDark: `${largeClass} bg-ink text-white hover:bg-body`,
  /** "Check in Stripe" */
  dark: `${mediumClass} bg-ink text-white hover:bg-body`,
  /** A pop-up's action that cannot be used yet: grey, the text not faded (Figma 20c). */
  idle: `${pillClass} cursor-not-allowed bg-canvas px-5 py-2.5 leading-4 font-semibold text-ink`,
  /** "Save & publish" on Pricing: grey, not faded, while there is nothing to publish. */
  publish: `${pillClass} px-5 py-2.5 leading-4 font-semibold bg-lime text-ink enabled:hover:brightness-95 disabled:bg-[#e8e8e3] disabled:text-ink/60`,
  /** "Cancel" beside the title on Pricing: the outline on the grey page. */
  ghost: `${mediumClass} border border-ink/12 text-ink hover:bg-white`,
  /** "Cancel" on the dark bar at the bottom of Pricing */
  onDark: `${mediumClass} border border-white/20 text-white hover:bg-white/10`,
};

type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  /** Disables the button while a call is running. */
  loading?: boolean;
};

export function Button({
  className,
  loading = false,
  disabled,
  type = 'button',
  ...props
}: ButtonProps) {
  return (
    <button
      {...props}
      type={type}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      className={cn(primaryButtonClass, className)}
    />
  );
}
