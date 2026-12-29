import { Switch } from '@/components/switch';
import { cn } from '@/lib/cn';
import { dateFieldLabel } from '@/lib/format';

/** The most the API takes: a wrong year must not draw thousands of rows. */
const MAX_DAYS = 366;

/** The dates from the first to the last day: "2026-10-24", "2026-10-25", … */
export function daysBetween(startsOn: string, endsOn: string) {
  const days: string[] = [];
  if (!startsOn || !endsOn) return days;
  const day = new Date(`${startsOn}T00:00Z`);
  for (; days.length < MAX_DAYS; day.setUTCDate(day.getUTCDate() + 1)) {
    const date = day.toISOString().slice(0, 10);
    if (date > endsOn) break;
    days.push(date);
  }
  return days;
}

/** Figma 19c · Coverage days: a switch for every day of the event. */
export function CoverageDays({
  days,
  unavailable,
  onChange,
}: {
  days: string[];
  /** The days that are off. */
  unavailable: string[];
  onChange: (unavailable: string[]) => void;
}) {
  return (
    <fieldset>
      <legend className="mb-2 text-[13px] leading-[18px] font-medium">
        Coverage days
      </legend>
      <p className="text-xs leading-4 text-muted">
        Days come from the start and end dates. Turn off a day you can’t cover —
        customers can’t book matches on that day.
      </p>
      <ul className="mt-2 divide-y divide-line rounded-xl border border-line">
        {days.map((day) => {
          const label = dateFieldLabel(day);
          const isOn = !unavailable.includes(day);
          return (
            <li key={day} className="flex items-center gap-3 px-4 py-3">
              <div className="min-w-0 flex-1">
                <p className="text-sm leading-5 font-medium">{label}</p>
                <p
                  className={cn(
                    'mt-0.5 text-xs leading-4',
                    isOn ? 'text-green' : 'text-danger',
                  )}
                >
                  {isOn
                    ? 'Accepting requests'
                    : 'Unavailable · not shown to customers'}
                </p>
              </div>
              <Switch
                label={`Cover ${label}`}
                checked={isOn}
                onChange={(on) =>
                  onChange(
                    on
                      ? unavailable.filter((other) => other !== day)
                      : [...unavailable, day].toSorted(),
                  )
                }
              />
            </li>
          );
        })}
      </ul>
    </fieldset>
  );
}
