import type { ReactNode } from 'react';
import { cn } from '@/lib/cn';

export type Stat = {
  label: string;
  icon: string;
  /** The circle behind the icon. */
  tint: string;
  /** Left out while it loads. */
  value?: ReactNode;
};

/** The white counters at the top of the Dashboard and of Payments. */
export function StatCards({
  stats,
  isError,
  className,
}: {
  stats: Stat[];
  isError: boolean;
  /** The grid's columns. */
  className: string;
}) {
  return (
    <dl className={cn('grid gap-2', className)}>
      {stats.map((stat) => (
        <div
          key={stat.label}
          className="flex items-center gap-4 rounded-2xl bg-white p-4 max-md:gap-3 max-md:p-3"
        >
          <span
            className={cn(
              'grid size-[46px] shrink-0 place-items-center rounded-full',
              stat.tint,
            )}
          >
            <img src={stat.icon} alt="" width={20} height={20} />
          </span>
          <div className="flex min-w-0 flex-col gap-1">
            <dt className="text-sm leading-[18px] font-medium text-body">
              {stat.label}
            </dt>
            <dd className="text-lg leading-[22px] font-semibold">
              {stat.value ?? (isError ? '–' : '…')}
            </dd>
          </div>
        </div>
      ))}
    </dl>
  );
}
