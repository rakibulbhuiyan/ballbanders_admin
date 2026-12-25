import { cn } from '@/lib/cn';

/**
 * The row of pills above a table. The chosen one is lime. `phoneTabs`: on a phone they are tabs
 * instead, the chosen one underlined, in a row that scrolls sideways (Figma 02 – Mobile).
 */
export function FilterChips<Value extends string>({
  label,
  options,
  active,
  onChange,
  phoneTabs = false,
}: {
  /** What the pills choose, for screen readers. */
  label: string;
  options: { value: Value; label: string }[];
  active: Value;
  onChange: (value: Value) => void;
  phoneTabs?: boolean;
}) {
  return (
    // On a phone the pills are one row that scrolls sideways, up to the edges of the card.
    <fieldset
      aria-label={label}
      className={cn(
        'flex min-w-0 max-md:[scrollbar-width:none] max-md:overflow-x-auto md:flex-wrap md:gap-2',
        phoneTabs
          ? // The grey line is a shadow inside the row, so the underline of the chosen tab covers it:
            // a border would be outside the scrolling area, which would cut the underline off.
            'max-md:shadow-[inset_0_-1px_0_var(--color-line)]'
          : 'gap-2 max-md:-mx-4 max-md:-my-1 max-md:px-4 max-md:py-1',
      )}
    >
      {options.map((option) => (
        <button
          key={option.value}
          type="button"
          aria-pressed={option.value === active}
          onClick={() => onChange(option.value)}
          className={cn(
            'h-8 shrink-0 cursor-pointer rounded-full border px-[11px] text-[13px] leading-[1.4] font-medium whitespace-nowrap focus-visible:outline-2 focus-visible:outline-ink',
            option.value === active
              ? 'border-lime bg-lime text-ink'
              : 'border-line text-body hover:bg-canvas',
            phoneTabs &&
              'max-md:h-auto max-md:rounded-none max-md:border-0 max-md:border-b-2 max-md:bg-transparent max-md:px-3 max-md:pt-1.5 max-md:pb-3 max-md:text-sm max-md:leading-5 max-md:hover:bg-transparent max-md:focus-visible:-outline-offset-2',
            phoneTabs &&
              (option.value === active
                ? 'max-md:border-ink'
                : 'max-md:border-transparent max-md:font-normal max-md:text-muted'),
          )}
        >
          {option.label}
        </button>
      ))}
    </fieldset>
  );
}
