import { useEffect, useId, useState, type KeyboardEvent } from 'react';
import chevronIcon from '@/assets/admin/icon-chevron-left.svg';
import { inputClass, type ControlProps } from '@/components/form-field';
import { cn } from '@/lib/cn';

/**
 * Figma 19b1: a field that opens a list. The focus stays on the field, which names the grey
 * option for screen readers. The arrow keys move it and typing a letter jumps to an option.
 */
export function Select({
  value,
  options,
  placeholder,
  phoneRadios = false,
  onChange,
  ...control
}: ControlProps & {
  value: string;
  options: { value: string; label: string }[];
  placeholder: string;
  /** On a phone each option has a radio button (Figma 22c – Mobile). */
  phoneRadios?: boolean;
  onChange: (value: string) => void;
}) {
  const listId = useId();
  const [isOpened, setOpen] = useState(false);
  // No empty card. Options that are still loading show as soon as they are here.
  const open = isOpened && options.length > 0;
  const [active, setActive] = useState(0);
  const selected = options.findIndex((option) => option.value === value);
  const optionId = (index: number) => `${listId}-${index}`;

  // At the bottom of a drawer the list opens below what shows.
  useEffect(() => {
    if (open)
      document.getElementById(listId)?.scrollIntoView({ block: 'nearest' });
  }, [open, listId]);

  function show() {
    setActive(Math.max(0, selected));
    setOpen(true);
  }

  function move(index: number) {
    setActive(index);
    document
      .getElementById(optionId(index))
      ?.scrollIntoView({ block: 'nearest' });
  }

  function choose(index: number) {
    const option = options[index];
    if (option) onChange(option.value);
    setOpen(false);
  }

  function onKeyDown(event: KeyboardEvent) {
    const { key } = event;
    if (!open) {
      if (key !== 'ArrowDown' && key !== 'ArrowUp') return;
      event.preventDefault();
      show();
      return;
    }
    const last = options.length - 1;
    const moves: Record<string, number> = {
      ArrowDown: Math.min(active + 1, last),
      ArrowUp: Math.max(active - 1, 0),
      Home: 0,
      End: last,
    };
    if (moves[key] !== undefined) {
      event.preventDefault();
      move(moves[key]);
    } else if (key === 'Enter' || key === ' ') {
      event.preventDefault();
      choose(active);
    } else if (key === 'Escape') {
      // Closes the list only, not the panel around it.
      event.preventDefault();
      setOpen(false);
    } else if (key.length === 1) {
      const starts = (index: number) =>
        options[index]!.label.toLowerCase().startsWith(key.toLowerCase());
      // From the option after the grey one, and round again.
      const next = options
        .map((_, step) => (active + 1 + step) % options.length)
        .find(starts);
      if (next !== undefined) move(next);
    }
  }

  return (
    <div className="relative">
      <button
        {...control}
        type="button"
        // oxlint-disable-next-line jsx-a11y/prefer-tag-over-role
        role="combobox"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={listId}
        aria-activedescendant={open ? optionId(active) : undefined}
        onClick={() => (isOpened ? setOpen(false) : show())}
        onKeyDown={onKeyDown}
        onBlur={() => setOpen(false)}
        className={cn(
          inputClass,
          'flex! cursor-pointer items-center justify-between gap-2 text-left aria-expanded:border-ink',
        )}
      >
        <span className={cn('truncate', selected < 0 && 'text-muted')}>
          {options[selected]?.label ?? placeholder}
        </span>
        <img
          src={chevronIcon}
          alt=""
          width={16}
          height={16}
          className="shrink-0 -rotate-90"
        />
      </button>
      {open && (
        <div
          id={listId}
          // oxlint-disable-next-line jsx-a11y/prefer-tag-over-role
          role="listbox"
          tabIndex={-1}
          // Keeps the focus on the field, which would close the list before the click.
          onMouseDown={(event) => event.preventDefault()}
          className={cn(
            'absolute inset-x-0 top-full z-10 mt-2 flex max-h-[252px] flex-col gap-0.5 overflow-y-auto rounded-lg border border-line bg-white p-1.5 shadow-[0_8px_24px_0_#0000001a]',
            phoneRadios &&
              'max-md:mt-1 max-md:gap-0 max-md:border-black/16 max-md:p-2 max-md:shadow-[0_2px_44px_0_#00000029]',
          )}
        >
          {options.map((option, index) => (
            // The field handles the keys.
            // oxlint-disable-next-line jsx-a11y/click-events-have-key-events
            <div
              key={option.value}
              id={optionId(index)}
              // oxlint-disable-next-line jsx-a11y/prefer-tag-over-role
              role="option"
              tabIndex={-1}
              aria-selected={index === selected}
              onPointerMove={() => index !== active && setActive(index)}
              onClick={() => choose(index)}
              className={cn(
                'flex h-[38px] shrink-0 cursor-pointer items-center rounded-md px-3 text-sm',
                index === active && 'bg-canvas',
                phoneRadios &&
                  'max-md:h-9 max-md:gap-2 max-md:bg-white max-md:px-2 max-md:font-medium',
                phoneRadios && index !== selected && 'max-md:text-body',
              )}
            >
              {phoneRadios && (
                <span
                  aria-hidden
                  className={cn(
                    'size-5 shrink-0 rounded-full border bg-clip-content p-0.5 md:hidden',
                    index === selected ? 'border-ink bg-ink' : 'border-ink/16',
                  )}
                />
              )}
              {option.label}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
