import { inputClass, type ControlProps } from '@/components/form-field';
import { cn } from '@/lib/cn';

/** The design has no calendar icon: a click anywhere on the field opens the calendar. */
export function DateInput({
  value,
  onChange,
  ...props
}: ControlProps & {
  min?: string;
  max?: string;
  value: string;
  onChange: (value: string) => void;
}) {
  return (
    <input
      {...props}
      max={props.max ?? '9999-12-31'}
      type="date"
      value={value}
      onChange={({ target }) => onChange(target.value)}
      className={cn(
        inputClass,
        'relative appearance-none [&::-webkit-calendar-picker-indicator]:absolute [&::-webkit-calendar-picker-indicator]:inset-0 [&::-webkit-calendar-picker-indicator]:size-full [&::-webkit-calendar-picker-indicator]:cursor-pointer [&::-webkit-calendar-picker-indicator]:opacity-0',
        !value && 'text-muted',
      )}
    />
  );
}
