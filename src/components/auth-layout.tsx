import type { ReactNode } from 'react';
import { Link } from 'react-router';
import brandPanel from '@/assets/auth/brand-panel.png';

/** The sign-in screens (Figma 00 to 00h): the photo panel on the left, the form on the right. */
export function AuthLayout({ children }: { children: ReactNode }) {
  return (
    <div className="flex min-h-dvh gap-5 bg-white p-5">
      <aside className="relative hidden w-[700px] max-w-[50%] shrink-0 flex-col justify-between overflow-hidden rounded-2xl p-10 lg:flex">
        <img
          src={brandPanel}
          alt=""
          className="absolute inset-0 size-full object-cover"
        />
        <div className="absolute inset-0 bg-linear-to-b from-ink/35 via-ink/10 via-45% to-ink/90" />
        <p className="relative font-display text-xl text-white">BALLBANDARS</p>
        <div className="relative flex flex-col gap-3">
          <span className="w-fit rounded-full bg-lime px-2.5 py-1 text-xs leading-[1.4] font-semibold text-ink">
            Admin
          </span>
          <p className="text-[40px] leading-[1.14] font-semibold tracking-[-0.8px] text-white">
            Every booking, match and payment in one place.
          </p>
          <p className="text-base leading-[1.4] text-white/80">
            Review requests, confirm payments and keep the coverage schedule
            clear.
          </p>
        </div>
      </aside>
      <main className="flex flex-1 flex-col items-center justify-center gap-10">
        <p className="font-display text-xl text-ink lg:hidden">BALLBANDARS</p>
        <div className="w-full max-w-[508px]">{children}</div>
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
      <h1 className="text-[32px] leading-[1.3] font-semibold tracking-[-0.64px] text-ink">
        {title}
      </h1>
      <p className="text-base leading-[1.4] text-body">{children}</p>
    </div>
  );
}

/** "← Back to sign in" under the button. */
export function BackToSignIn() {
  return (
    <Link
      to="/sign-in"
      className="text-sm leading-[1.4] font-medium text-ink hover:underline focus-visible:underline"
    >
      ← Back to sign in
    </Link>
  );
}
