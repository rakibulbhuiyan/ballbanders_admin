import { cn } from '@/lib/cn';

/** The row of pills above a table. The chosen one is lime. */
export function FilterChips<Value extends string>({
  label,
  options,
  active,
  onChange,
}: {
  /** What the pills choose, for screen readers. */
  label: string;
  options: { value: Value; label: string }[];
  active: Value;
  onChange: (value: Value) => void;
}) {
  return (
    // On a phone the pills are one row that scrolls sideways, up to the edges of the card.
    <fieldset
      aria-label={label}
      className="flex min-w-0 gap-2 max-md:-mx-4 max-md:-my-1 max-md:[scrollbar-width:none] max-md:overflow-x-auto max-md:px-4 max-md:py-1 md:flex-wrap"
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
          )}
        >
          {option.label}
        </button>
      ))}
    </fieldset>
  );
}
