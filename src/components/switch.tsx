/** An on/off switch. `label` is for screen readers: the row or the column says what it is. */
export function Switch({
  label,
  checked,
  onChange,
}: {
  label: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
}) {
  return (
    <span className="relative inline-flex shrink-0 align-middle">
      <input
        type="checkbox"
        role="switch"
        aria-label={label}
        checked={checked}
        aria-checked={checked}
        onChange={(event) => onChange(event.target.checked)}
        className="peer h-5 w-9 cursor-pointer appearance-none rounded-full bg-white ring-1 ring-line transition-colors ring-inset checked:bg-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink disabled:cursor-not-allowed disabled:opacity-60 forced-colors:appearance-auto"
      />
      <span
        aria-hidden
        // On: a lime knob on the dark track (Figma 21). Off: grey on white (19c).
        className="pointer-events-none absolute top-0.5 left-0.5 size-4 rounded-full bg-[#e0e0e0] transition-[translate,background-color] peer-checked:translate-x-4 peer-checked:bg-lime forced-colors:hidden"
      />
    </span>
  );
}
