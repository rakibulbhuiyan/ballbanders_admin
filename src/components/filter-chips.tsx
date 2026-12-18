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
    <fieldset aria-label={label} className="flex flex-wrap gap-2">
      {options.map((option) => (
        <button
          key={option.value}
          type="button"
          aria-pressed={option.value === active}
          onClick={() => onChange(option.value)}
          className={cn(
            'h-8 cursor-pointer rounded-full border px-[11px] text-[13px] leading-[1.4] font-medium whitespace-nowrap focus-visible:outline-2 focus-visible:outline-ink',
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
