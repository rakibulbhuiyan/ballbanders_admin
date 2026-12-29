import { useEffect, useId, useRef, useState, type FormEvent } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { bookingsKey } from '@/api/bookings';
import { errorMessage, fieldErrors } from '@/api/errors';
import {
  createEvent,
  eventQueries,
  eventsKey,
  updateEvent,
  uploadEventImage,
  type EventBody,
  type EventRow,
} from '@/api/events';
import { CoverageDays, daysBetween } from '@/components/coverage-days';
import { DateInput } from '@/components/date-input';
import { Drawer } from '@/components/drawer';
import { FormField, inputClass, radioClass } from '@/components/form-field';
import { ImageField } from '@/components/image-field';
import { Select } from '@/components/select';
import { useToast } from '@/components/toast';

const statuses: { value: EventRow['booking_status']; label: string }[] = [
  { value: 'accepting', label: 'Accepting' },
  { value: 'coming_soon', label: 'Coming soon' },
  { value: 'closed', label: 'Closed' },
];

const toFields = (event?: EventRow) => ({
  name: event?.name ?? '',
  league_id: event?.league.id ?? '',
  starts_on: event?.starts_on ?? '',
  ends_on: event?.ends_on ?? '',
  location: event?.location ?? '',
  booking_status: event?.booking_status ?? 'coming_soon',
  // Add event has no coverage days (Figma 19b): every day of a new event is covered.
  ...(event && { unavailable_days: event.unavailable_days }),
});
type Fields = ReturnType<typeof toFields>;
const shownErrors = [...Object.keys(toFields()), 'image_id'];

/** Figma 19b and 19b1 Add event, 19c Edit event. */
export function EventDrawer({
  event,
  onClose,
}: {
  /** The event to edit. Left out: a new one. */
  event?: EventRow;
  onClose: () => void;
}) {
  const toast = useToast();
  const queryClient = useQueryClient();
  const formId = useId();
  const formRef = useRef<HTMLFormElement>(null);
  const leagues = useQuery(eventQueries.leagues());
  const [fields, setFields] = useState(() => toFields(event));
  const [image, setImage] = useState(event?.image ?? null);
  const set = (change: Partial<Fields>) => setFields({ ...fields, ...change });

  const upload = useMutation({
    mutationFn: uploadEventImage,
    onSuccess: setImage,
  });

  const days = daysBetween(fields.starts_on, fields.ends_on);

  const save = useMutation({
    mutationFn: () => {
      if (!event)
        // The API has a message for each field that is left out.
        return createEvent({
          ...fields,
          league_id: fields.league_id || undefined,
          starts_on: fields.starts_on || undefined,
          ends_on: fields.ends_on || undefined,
          image_id: image?.id,
        } as EventBody);
      const before = toFields(event);
      const changed = Object.entries(fields).filter(
        ([name, value]) => value !== before[name as keyof Fields],
      );
      return updateEvent(event.id, {
        ...Object.fromEntries(changed),
        // With new dates, not the days that are no longer in the event.
        ...(fields.unavailable_days !== before.unavailable_days && {
          unavailable_days: fields.unavailable_days?.filter(
            (day) => day >= fields.starts_on && day <= fields.ends_on,
          ),
        }),
        ...(image && image.id !== event.image?.id && { image_id: image.id }),
      });
    },
    onSuccess: (saved) => {
      toast(`${saved.name} ${event ? 'updated' : 'added'}`);
      // The schedule and the requests show the event too.
      void queryClient.invalidateQueries({ queryKey: eventsKey });
      void queryClient.invalidateQueries({ queryKey: bookingsKey });
      onClose();
    },
  });

  const errors = fieldErrors(save.error);
  const uploadError =
    upload.error &&
    (fieldErrors(upload.error).file ?? errorMessage(upload.error));
  // Not about a field shown here, such as when the server cannot be reached.
  const otherError =
    save.error && !shownErrors.some((name) => errors[name])
      ? (Object.values(errors)[0] ?? errorMessage(save.error))
      : null;

  // The wrong field can be above what a phone shows.
  useEffect(() => {
    if (save.error)
      formRef.current
        ?.querySelector<HTMLElement>('[aria-invalid="true"]')
        ?.focus();
  }, [save.error]);

  function onSubmit(submitted: FormEvent) {
    submitted.preventDefault();
    if (!save.isPending && !upload.isPending) save.mutate();
  }

  return (
    <Drawer
      title={event ? 'Edit event' : 'Add event'}
      confirmLabel={event ? 'Save changes' : 'Add event'}
      formId={formId}
      disabled={upload.isPending}
      loading={save.isPending}
      onClose={onClose}
      phoneSheet
      className="max-md:[--field-height:42px] max-md:[--field-label-leading:18px]"
    >
      <form id={formId} ref={formRef} noValidate onSubmit={onSubmit}>
        {/* Nothing can be changed while it is being saved. */}
        <fieldset
          disabled={save.isPending}
          className="flex min-w-0 flex-col gap-4 max-md:gap-5"
        >
          <FormField label="Event name *" error={errors.name}>
            {(control) => (
              <input
                {...control}
                maxLength={120}
                autoComplete="off"
                placeholder="e.g. ECNL Spring Kickoff"
                value={fields.name}
                onChange={({ target }) => set({ name: target.value })}
                className={inputClass}
              />
            )}
          </FormField>
          <FormField
            label="League *"
            error={
              errors.league_id ??
              (leagues.error ? errorMessage(leagues.error) : undefined)
            }
          >
            {(control) => (
              <Select
                {...control}
                placeholder="Select league"
                options={(
                  leagues.data?.results ?? (event ? [event.league] : [])
                ).map(({ id, name }) => ({ value: id, label: name }))}
                value={fields.league_id}
                onChange={(league_id) => set({ league_id })}
              />
            )}
          </FormField>
          <div className="grid grid-cols-2 gap-3">
            <FormField label="Start date *" error={errors.starts_on}>
              {(control) => (
                <DateInput
                  {...control}
                  value={fields.starts_on}
                  onChange={(starts_on) => set({ starts_on })}
                />
              )}
            </FormField>
            <FormField label="End date *" error={errors.ends_on}>
              {(control) => (
                <DateInput
                  {...control}
                  min={fields.starts_on}
                  value={fields.ends_on}
                  onChange={(ends_on) => set({ ends_on })}
                />
              )}
            </FormField>
          </div>
          <FormField label="Location *" error={errors.location}>
            {(control) => (
              <input
                {...control}
                maxLength={120}
                autoComplete="off"
                placeholder="City, State"
                value={fields.location}
                onChange={({ target }) => set({ location: target.value })}
                className={inputClass}
              />
            )}
          </FormField>
          <FormField
            label="Event image *"
            error={uploadError ?? errors.image_id}
          >
            {(control) => (
              <ImageField
                {...control}
                image={image}
                uploading={upload.isPending}
                onPick={(file) => upload.mutate(file)}
              />
            )}
          </FormField>
          <fieldset>
            <legend className="mb-3 text-[13px] leading-[19px] font-medium">
              Booking status
            </legend>
            <div className="flex flex-wrap gap-x-6 gap-y-3">
              {statuses.map(({ value, label }) => (
                <label
                  key={value}
                  className="flex cursor-pointer items-center gap-2 rounded-xs text-sm leading-[18px] font-medium has-focus-visible:outline-2 has-focus-visible:outline-offset-4 has-focus-visible:outline-ink"
                >
                  <input
                    type="radio"
                    name="booking_status"
                    checked={value === fields.booking_status}
                    onChange={() => set({ booking_status: value })}
                    className={radioClass}
                  />
                  {label}
                </label>
              ))}
            </div>
            {errors.booking_status && (
              <p
                role="alert"
                className="mt-2 text-[13px] leading-4 text-danger"
              >
                {errors.booking_status}
              </p>
            )}
          </fieldset>
          {fields.unavailable_days && days.length > 0 && (
            <CoverageDays
              days={days}
              unavailable={fields.unavailable_days}
              onChange={(unavailable_days) => set({ unavailable_days })}
            />
          )}
          {otherError && (
            <p role="alert" className="text-[13px] leading-[1.4] text-danger">
              {otherError}
            </p>
          )}
        </fieldset>
      </form>
    </Drawer>
  );
}
