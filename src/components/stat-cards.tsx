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
  phoneStack = false,
  phoneGrid = false,
  className,
}: {
  stats: Stat[];
  isError: boolean;
  /**
   * On a phone: two columns of cards with the icon over the text, and the last card as a row
   * across both, its value on the right (Figma Dashboard version 01 – Mobile).
   */
  phoneStack?: boolean;
  /** On a phone: every card has the icon over the text (Figma 20 – Mobile). */
  phoneGrid?: boolean;
  /** The grid's columns. */
  className: string;
}) {
  return (
    <dl className={cn('grid gap-2', className)}>
      {stats.map((stat) => (
        <div
          key={stat.label}
          className={cn(
            'group flex items-center gap-4 rounded-2xl bg-white p-4',
            phoneGrid
              ? 'max-md:flex-col max-md:px-3.5 max-md:text-center'
              : phoneStack
                ? 'max-md:flex-col max-md:text-center max-md:last:col-span-2 max-md:last:flex-row max-md:last:p-3.5 max-md:last:text-left'
                : 'max-md:gap-3 max-md:p-3',
          )}
        >
          <span
            className={cn(
              'grid size-[46px] shrink-0 place-items-center rounded-full',
              (phoneStack || phoneGrid) && 'max-md:size-9',
              stat.tint,
            )}
          >
            <img src={stat.icon} alt="" width={20} height={20} />
          </span>
          <div
            className={cn(
              'flex min-w-0 flex-col gap-1',
              phoneStack &&
                'max-md:gap-0.5 max-md:group-last:flex-1 max-md:group-last:flex-row max-md:group-last:items-center max-md:group-last:justify-between max-md:group-last:gap-3',
            )}
          >
            <dt
              className={cn(
                'text-sm leading-[18px] font-medium text-body',
                phoneStack && 'max-md:text-[13px] max-md:leading-5',
                phoneGrid && 'max-md:text-[13px]',
              )}
            >
              {stat.label}
            </dt>
            <dd
              className={cn(
                'text-lg leading-[22px] font-semibold',
                (phoneStack || phoneGrid) && 'max-md:text-xl max-md:leading-6',
              )}
            >
              {stat.value ?? (isError ? '–' : '…')}
            </dd>
          </div>
        </div>
      ))}
    </dl>
  );
}
