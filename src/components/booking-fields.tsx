import {
  useEffect,
  useState,
  type InputHTMLAttributes,
  type ReactNode,
  type RefObject,
} from 'react';
import { compactButtonClass } from '@/components/button';
import { DateInput } from '@/components/date-input';
import { FormField, inputClass } from '@/components/form-field';
import { Select } from '@/components/select';
import { cn } from '@/lib/cn';

// The parts of the New booking and Edit booking drawers (Figma 22a and 22e).

/**
 * For `Drawer`: these two have other sizes than the one of the events (Figma 19b). A phone has
 * fields of 42px (22a and 22e – Mobile).
 */
export const bookingDrawerClass =
  '[--drawer-header:63px] [--drawer-end:24px] [--field-height:39px] [--field-label-leading:16px] max-md:[--field-height:42px] max-md:[--field-label-leading:18px]';

/**
 * Moves the focus to the first field of a part (a match, a player) that the admin has just added
 * or opened: the button they pressed is gone by then. Set the name of the part as `data-part`.
 */
export function useFocusPart(form: RefObject<HTMLFormElement | null>) {
  const [part, setPart] = useState('');
  useEffect(() => {
    if (part)
      form.current
        ?.querySelector<HTMLElement>(`[data-part="${part}"] input`)
        ?.focus();
  }, [form, part]);
  return setPart;
}

type FieldProps = {
  label: string;
  value: string;
  error?: string;
  onChange: (value: string) => void;
};

export function TextInput({
  label,
  value,
  error,
  onChange,
  ...input
}: FieldProps &
  Pick<
    InputHTMLAttributes<HTMLInputElement>,
    'type' | 'inputMode' | 'maxLength' | 'placeholder'
  >) {
  return (
    <FormField label={label} error={error}>
      {(control) => (
        <input
          autoComplete="off"
          {...input}
          {...control}
          value={value}
          onChange={({ target }) => onChange(target.value)}
          className={inputClass}
        />
      )}
    </FormField>
  );
}

export function SelectInput({
  label,
  value,
  options,
  placeholder = '',
  error,
  onChange,
}: FieldProps & {
  options: (string | { value: string; label: string })[];
  placeholder?: string;
}) {
  const list = options.map((option) =>
    typeof option === 'string' ? { value: option, label: option } : option,
  );
  // Customers type their league and position, so a booking can have one that is not in the list.
  if (value && !list.some((option) => option.value === value))
    list.unshift({ value, label: value });
  return (
    <FormField label={label} error={error}>
      {(control) => (
        <Select
          {...control}
          placeholder={placeholder}
          options={list}
          value={value}
          onChange={onChange}
        />
      )}
    </FormField>
  );
}

export function DateField({
  label,
  error,
  invalid,
  ...input
}: FieldProps & {
  invalid?: boolean;
  min?: string;
  max?: string;
}) {
  return (
    <FormField label={label} error={error} invalid={invalid}>
      {(control) => <DateInput {...input} {...control} />}
    </FormField>
  );
}

export type MatchPlace = {
  date: string;
  kickoff: string;
  field: string;
  opponent: string;
};

/** Date and Kickoff, then Field and Opponent. The times are where the event is. */
export function MatchPlaceFields({
  value,
  errors,
  conflicting = [],
  min,
  max,
  onChange,
}: {
  value: MatchPlace;
  errors: Partial<Record<keyof MatchPlace, string>>;
  /** The fields that cause a scheduling conflict. They turn red. */
  conflicting?: (keyof MatchPlace)[];
  /** The days of the event. */
  min?: string;
  max?: string;
  onChange: (change: Partial<MatchPlace>) => void;
}) {
  return (
    <>
      <Pair>
        <DateField
          label="Date *"
          min={min}
          max={max}
          value={value.date}
          error={errors.date}
          invalid={conflicting.includes('date')}
          onChange={(date) => onChange({ date })}
        />
        <FormField
          label="Kickoff *"
          error={errors.kickoff}
          invalid={conflicting.includes('kickoff')}
        >
          {(control) => (
            <input
              {...control}
              // The browser draws the clock icon.
              type="time"
              value={value.kickoff}
              onChange={({ target }) => onChange({ kickoff: target.value })}
              className={cn(
                inputClass,
                'appearance-none [&::-webkit-calendar-picker-indicator]:cursor-pointer',
                !value.kickoff && 'text-muted',
              )}
            />
          )}
        </FormField>
      </Pair>
      <Pair>
        <FormField
          label="Field *"
          error={errors.field}
          invalid={conflicting.includes('field')}
        >
          {(control) => (
            <input
              {...control}
              autoComplete="off"
              maxLength={100}
              value={value.field}
              onChange={({ target }) => onChange({ field: target.value })}
              className={inputClass}
            />
          )}
        </FormField>
        <TextInput
          label="Opponent *"
          maxLength={100}
          value={value.opponent}
          error={errors.opponent}
          onChange={(opponent) => onChange({ opponent })}
        />
      </Pair>
    </>
  );
}

/** "Additional note": grows with its text. */
export function NoteField({
  value,
  error,
  onChange,
}: Omit<FieldProps, 'label'>) {
  return (
    <FormField label="Additional note" error={error}>
      {(control) => (
        <textarea
          {...control}
          maxLength={1000}
          placeholder="Write note…"
          value={value}
          onChange={({ target }) => onChange(target.value)}
          className={cn(
            inputClass,
            'field-sizing-content h-auto! max-h-48 min-h-[72px] resize-none py-2.5 leading-[17px] max-md:leading-5 max-md:placeholder:text-sm max-md:placeholder:text-[#999994]',
          )}
        />
      )}
    </FormField>
  );
}

/** Two fields side by side. `stacked`: on a phone, one under the other. */
export const Pair = ({
  stacked = false,
  children,
}: {
  stacked?: boolean;
  children: ReactNode;
}) => (
  <div
    className={cn('grid grid-cols-2 gap-3', stacked && 'max-md:grid-cols-1')}
  >
    {children}
  </div>
);

/** A title with its fields. */
export function FormSection({
  title,
  action,
  small = false,
  part,
  className,
  children,
}: {
  title: string;
  /** Sits at the right of the title. */
  action?: ReactNode;
  /** A part of another section: "Match 1" under "Matches" (Figma 22a). */
  small?: boolean;
  /** For useFocusPart. */
  part?: string;
  className?: string;
  children: ReactNode;
}) {
  const Title = small ? 'h4' : 'h3';
  return (
    <section
      aria-label={title}
      data-part={part}
      className={cn('flex flex-col', small ? 'gap-3' : 'gap-4', className)}
    >
      <div className="flex items-center justify-between gap-2">
        <Title
          className={cn(
            'font-semibold',
            small
              ? 'text-[13px] leading-4 max-md:leading-[18px] max-md:font-medium max-md:text-muted'
              : 'text-sm leading-[17px] max-md:leading-5',
          )}
        >
          {title}
        </Title>
        {action}
      </div>
      {children}
    </section>
  );
}

/** "Edit" and "Remove" of a card: the name of the card is for screen readers. */
export function CardButton({
  action,
  of,
  onClick,
  className,
}: {
  action: 'Edit' | 'Remove';
  of: string;
  onClick: () => void;
  className?: string;
}) {
  return (
    <button
      type="button"
      aria-label={`${action} ${of}`}
      onClick={onClick}
      className={cn(
        compactButtonClass.small,
        'px-3.5! max-md:py-[7px] max-md:leading-4.5 max-md:font-semibold',
        className,
      )}
    >
      {action}
    </button>
  );
}

/** Figma "Card (saved)": a part that is filled in, folded to what it says. */
export function SavedCard({
  title,
  facts,
  dense = false,
  onEdit,
  onRemove,
}: {
  title: string;
  /** `wide` takes the whole row. */
  facts: { label: string; value: string; wide?: boolean }[];
  /** The rows of a match are closer together (Figma 22e1). */
  dense?: boolean;
  onEdit: () => void;
  /** Left out: it cannot be removed. */
  onRemove?: () => void;
}) {
  return (
    <section
      aria-label={title}
      className="rounded-xl border border-line max-md:rounded-[10px] max-md:border-[#e3e3de]"
    >
      <div className="flex items-center justify-between gap-2 border-b border-line px-4 py-3 max-md:border-[#ebebe5]">
        <h3 className="text-sm leading-[17px] font-semibold max-md:leading-5">
          {title}
        </h3>
        <div className="flex gap-2">
          <CardButton
            action="Edit"
            of={title}
            onClick={onEdit}
            className="max-md:border-[#d9d9d4]"
          />
          {onRemove && (
            <CardButton
              action="Remove"
              of={title}
              onClick={onRemove}
              className="max-md:border-[#d9d9d4] max-md:text-danger"
            />
          )}
        </div>
      </div>
      <dl
        className={cn(
          'grid grid-cols-2 gap-x-4 px-4 py-3.5',
          dense ? 'gap-y-3' : 'gap-y-3.5',
        )}
      >
        {facts.map(({ label, value, wide }) => (
          <div key={label} className={cn('min-w-0', wide && 'col-span-2')}>
            <dt className="text-[11px] leading-[13px] font-medium tracking-[0.38px] text-muted uppercase max-md:tracking-[0.44px] max-md:text-[#73736e]">
              {label}
            </dt>
            <dd className="mt-1 text-sm leading-5 font-medium wrap-anywhere max-md:font-normal">
              {value}
            </dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

/** "+ Add another player". On a phone the circle is an outline (Figma 22e – Mobile). */
export function AddButton({
  label,
  onClick,
  className,
}: {
  label: string;
  onClick: () => void;
  className?: string;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        'flex w-fit cursor-pointer items-center gap-2.5 rounded-full text-sm leading-[17px] font-medium hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink max-md:leading-5 max-md:font-semibold',
        className,
      )}
    >
      <span
        aria-hidden
        className="grid size-7 shrink-0 place-items-center rounded-full bg-lime text-xl leading-none font-normal max-md:border-[1.25px] max-md:border-ink max-md:bg-transparent"
      >
        <span className="max-md:hidden">+</span>
        <span className="relative size-3 before:absolute before:top-[5.25px] before:left-0 before:h-[1.5px] before:w-3 before:rounded-[1px] before:bg-ink after:absolute after:top-0 after:left-[5.25px] after:h-3 after:w-[1.5px] after:rounded-[1px] after:bg-ink md:hidden" />
      </span>
      {label}
    </button>
  );
}
