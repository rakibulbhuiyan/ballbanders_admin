import type { ReactNode } from 'react';
import { Link } from 'react-router';
import brandPanel from '@/assets/auth/brand-panel.png';
import { useToastShown } from '@/components/toast';
import { cn } from '@/lib/cn';

/**
 * The sign-in screens (Figma 00 to 00h): the photo panel on the left, the form on the right. The
 * panel is half the row, which is Figma's 700px on a 1440px screen, and its text grows on a 1920px one.
 * A tablet has the panel as a banner above the form, close to the photo's own shape.
 * A phone has no panel: a 64px top bar with the name, and the form under it (Figma "Responsive – 0").
 */
export function AuthLayout({ children }: { children: ReactNode }) {
  // A phone's toast sits where the form starts, so the form moves under it (Figma 00g – Mobile).
  const toastShown = useToastShown();
  return (
    <div className="flex min-h-dvh gap-5 bg-white p-5 max-md:flex-col max-md:gap-0 max-md:p-0 tablet:flex-col">
      <aside className="relative hidden w-1/2 shrink-0 flex-col justify-between overflow-hidden rounded-2xl p-10 min-[1800px]:p-14 md:flex tablet:h-[45dvh] tablet:min-h-80 tablet:w-full tablet:p-8">
        <img
          src={brandPanel}
          alt=""
          className="absolute inset-0 size-full object-cover"
        />
        <div className="absolute inset-0 bg-linear-to-b from-ink/35 via-ink/10 via-45% to-ink/90" />
        <p className="relative font-display text-xl text-white min-[1800px]:text-2xl">
          BALLBANDARS
        </p>
        <div className="relative flex flex-col gap-3">
          <span className="w-fit rounded-full bg-lime px-2.5 py-1 text-xs leading-[1.4] font-semibold text-ink">
            Admin
          </span>
          <p className="text-[40px] leading-[1.14] font-semibold tracking-[-0.02em] text-balance text-white max-xl:text-[32px] min-[1800px]:text-[52px]">
            Every booking, match and payment in one place.
          </p>
          <p className="text-base leading-[1.4] text-white/80 min-[1800px]:text-lg">
            Review requests, confirm payments and keep the coverage schedule
            clear.
          </p>
        </div>
      </aside>
      <main className="flex flex-1 flex-col items-center justify-center gap-10 max-md:items-stretch max-md:justify-start max-md:gap-8">
        <p className="flex h-16 items-center border-b border-line px-4 font-display text-xl text-ink md:hidden">
          BALLBANDARS
        </p>
        <div
          className={cn(
            'w-full max-w-[508px] max-md:max-w-none max-md:px-4',
            toastShown && 'max-md:pt-[60px]',
          )}
        >
          {children}
        </div>
      </main>
    </div>
  );
}

/** Title and the line under it. */
export function AuthHeading({
  title,
  children,
}: {
  title: string;
  children: ReactNode;
}) {
  return (
    <div className="flex flex-col gap-1">
      <h1 className="text-[32px] leading-[1.3] font-semibold tracking-[-0.64px] text-ink max-md:text-[24px] max-md:leading-[30px] max-md:tracking-[-0.48px]">
        {title}
      </h1>
      <p className="text-base leading-[1.4] text-body">{children}</p>
    </div>
  );
}

/** "← Back to sign in" under the button. A phone has it on the left (Figma 00d and 00h – Mobile). */
export function BackToSignIn() {
  return (
    <Link
      to="/sign-in"
      className="text-sm leading-[1.4] font-medium text-ink hover:underline focus-visible:underline max-md:self-start"
    >
      ← Back to sign in
    </Link>
  );
}
