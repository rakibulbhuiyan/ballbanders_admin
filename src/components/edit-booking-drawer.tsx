import { useEffect, useId, useRef, useState, type FormEvent } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Navigate, useNavigate, useParams } from 'react-router';
import {
  bookingFormQueries,
  conflictOf,
  editBooking,
  formErrors,
  type BookingChanges,
  type FormOptions,
} from '@/api/booking-form';
import {
  bookingQueries,
  bookingsKey,
  type BookingDetail,
} from '@/api/bookings';
import { ApiError, errorMessage, fieldErrors } from '@/api/errors';
import alertIcon from '@/assets/admin/icon-alert-red.svg';
import { matchTotal } from '@/components/approve-dialog';
import {
  bookingDrawerClass,
  FormSection,
  MatchPlaceFields,
  NoteField,
  Pair,
  SavedCard,
  SelectInput,
  TextInput,
  useFocusPart,
  type MatchPlace,
} from '@/components/booking-fields';
import { Drawer } from '@/components/drawer';
import { Banner } from '@/components/request-banner';
import { useToast } from '@/components/toast';
import { cn } from '@/lib/cn';
import { dateFieldLabel, money, timeFieldLabel } from '@/lib/format';
import { usePhone } from '@/lib/use-phone';

const toFields = (booking: BookingDetail) => ({
  matches: booking.matches.map((match) => ({
    id: match.id,
    date: match.date,
    kickoff: match.kickoff,
    field: match.field,
    opponent: match.opponent ?? '',
    video_format: match.video_format ?? '',
    content_format: match.content_format ?? '',
    note: match.note ?? '',
  })),
  players: booking.players.map((player) => ({ ...player })),
  // Whole team: the same on every match.
  team: {
    name: booking.matches[0]?.team_name ?? '',
    age_group: booking.matches[0]?.age_group ?? '',
  },
});
type Fields = ReturnType<typeof toFields>;
type Match = Fields['matches'][number];
type Player = Fields['players'][number];

/** The values that are not what they were. */
function changesOf<T extends object>(before: T, after: T) {
  return Object.fromEntries(
    Object.entries(after).filter(
      ([name, value]) => value !== before[name as keyof T],
    ),
  ) as Partial<T>;
}

/** Only what changed, so an edit never undoes what another admin has saved meanwhile. */
function toBody(before: Fields, after: Fields) {
  const changed = <T extends { id: string }>(old: T[], now: T[]) =>
    now.flatMap((item, index) => {
      const changes = changesOf(old[index]!, item);
      return Object.keys(changes).length > 0
        ? [{ id: item.id, ...changes }]
        : [];
    });
  const matches = changed(before.matches, after.matches);
  const players = changed(before.players, after.players);
  const team = changesOf(before.team, after.team);
  return {
    ...(matches.length > 0 && { matches }),
    ...(players.length > 0 && { players }),
    ...(Object.keys(team).length > 0 && { team }),
  } as BookingChanges;
}

/** The service in the drop-down of New booking that this booking was made with. */
function findService(options: FormOptions | undefined, booking: BookingDetail) {
  const { services, coverage } = booking;
  const value =
    coverage === 'whole_team'
      ? 'team_coverage'
      : services.includes('player_highlights') &&
          services.includes('raw_footage')
        ? 'highlight_raw'
        : services[0];
  return options?.services.find((service) => service.value === value);
}

/**
 * Figma 22a, and 22a1 when a match overlaps another booking. Over the request page. On a phone a
 * folded match or player is a card. The API cannot change the service or the number of matches, so
 * the Service field, Remove and Add Another Match of 22a – Mobile are left out.
 */
export function EditBookingDrawer() {
  const { id = '' } = useParams();
  const detail = useQuery(bookingQueries.detail(id));
  // Until then the page behind says that it is loading, or what went wrong.
  return detail.data ? <EditBooking key={id} booking={detail.data} /> : null;
}

function EditBooking({ booking: latest }: { booking: BookingDetail }) {
  // As it was when the drawer opened: the page behind can load it again.
  const [booking] = useState(latest);
  const [before] = useState(() => toFields(booking));
  const [fields, setFields] = useState(before);
  const toast = useToast();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const formId = useId();
  const formRef = useRef<HTMLFormElement>(null);
  const bannerRef = useRef<HTMLDivElement>(null);
  const options = useQuery(bookingFormQueries.options()).data;
  const service = findService(options, booking);
  const event = options?.events.find(({ id }) => id === booking.event_id);
  const isTeam = booking.coverage === 'whole_team';
  const phone = usePhone();

  /** The matches and players that show their fields. The others are one line. */
  const [open, setOpen] = useState(() =>
    [before.matches[0]?.id, before.players[0]?.id].filter(
      (id) => id !== undefined,
    ),
  );
  const focusPart = useFocusPart(formRef);

  const page = `/booking-requests/${booking.id}`;
  // In place of the drawer's own address, so Back does not open it again.
  const close = () => void navigate(page, { replace: true });

  const save = useMutation({
    mutationFn: (body: BookingChanges) => editBooking(booking.id, body),
    onSuccess: ({ message, email_sent, booking_request }) => {
      toast(message, email_sent === false ? 'error' : 'success');
      queryClient.setQueryData(
        bookingQueries.detail(booking.id).queryKey,
        booking_request,
      );
      close();
    },
    onError: (error, body) => {
      const conflict = conflictOf(error);
      // Someone else has closed or changed the request: nothing here can be saved any more.
      if (
        !conflict &&
        error instanceof ApiError &&
        [404, 409].includes(error.status)
      ) {
        toast(errorMessage(error), 'error');
        close();
        return;
      }
      const wrong = Object.keys(formErrors(error, sentIds(body))).map(
        (path) => path.split('.')[0]!,
      );
      const clashing = (conflict?.conflicts ?? []).map(
        ({ match_number }) => before.matches[match_number - 1]?.id ?? '',
      );
      setOpen((now) => [...now, ...wrong, ...clashing]);
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey: bookingsKey }),
  });

  const conflict = conflictOf(save.error);
  const errors = formErrors(save.error, sentIds(save.variables));
  // Not about a field shown here, such as when the server cannot be reached.
  const otherError =
    save.error && !conflict && Object.keys(errors).length === 0
      ? errorMessage(save.error)
      : null;

  // What is wrong can be above or below what the drawer shows.
  useEffect(() => {
    if (conflictOf(save.error))
      bannerRef.current?.scrollIntoView({ block: 'center' });
    else if (save.error)
      formRef.current
        ?.querySelector<HTMLElement>('[aria-invalid="true"]')
        ?.focus();
  }, [save.error]);

  if (!booking.actions.includes('edit')) return <Navigate to={page} replace />;

  function change(update: (now: Fields) => Fields) {
    setFields(update);
    // "Save anyway" is for the conflict on the screen only: after a change it is checked again.
    if (save.error && Object.keys(fieldErrors(save.error)).length === 0)
      save.reset();
  }
  const changeMatch = (id: string, update: Partial<Match>) =>
    change((now) => ({
      ...now,
      matches: now.matches.map((match) =>
        match.id === id ? { ...match, ...update } : match,
      ),
    }));
  const changePlayer = (id: string, update: Partial<Player>) =>
    change((now) => ({
      ...now,
      players: now.players.map((player) =>
        player.id === id ? { ...player, ...update } : player,
      ),
    }));
  const changeTeam = (update: Partial<Fields['team']>) =>
    change((now) => ({ ...now, team: { ...now.team, ...update } }));

  function show(id: string) {
    setOpen((now) => [...now, id]);
    focusPart(id);
  }

  function onSubmit(submitted: FormEvent) {
    submitted.preventDefault();
    if (save.isPending) return;
    save.mutate({
      ...toBody(before, fields),
      ...(conflict && { confirm_conflicts: true }),
    });
  }

  const ageGroups = options?.age_groups ?? [];
  return (
    <Drawer
      title={`Edit ${booking.request_number}`}
      confirmLabel={conflict ? 'Save anyway' : 'Save changes'}
      formId={formId}
      loading={save.isPending}
      onClose={close}
      phoneSheet
      // The field of a conflict has a red line only (22a1 – Mobile).
      className={cn(
        bookingDrawerClass,
        'max-md:[&_[aria-invalid=true]]:bg-white',
      )}
    >
      <form id={formId} ref={formRef} noValidate onSubmit={onSubmit}>
        {/* Nothing can be changed while it is being saved. */}
        <fieldset
          disabled={save.isPending}
          className="flex min-w-0 flex-col gap-5"
        >
          {conflict && (
            <div ref={bannerRef} role="alert" className="-mb-1 max-md:px-3">
              <Banner tone="red" icon={alertIcon} title={conflict.title}>
                {conflict.message}
              </Banner>
            </div>
          )}
          <FormSection title="Matches">
            <div className="flex flex-col gap-3">
              {fields.matches.map((match, index) => {
                const name = `Match ${index + 1}`;
                if (!open.includes(match.id))
                  return phone ? (
                    <SavedCard
                      key={match.id}
                      title={name}
                      dense
                      facts={matchFacts(
                        match,
                        booking,
                        fields.players,
                        service,
                      )}
                      onEdit={() => show(match.id)}
                    />
                  ) : (
                    <FoldedLine
                      key={match.id}
                      name={name}
                      facts={[
                        match.date && dateFieldLabel(match.date),
                        match.kickoff && timeFieldLabel(match.kickoff),
                        match.field,
                      ]}
                      onEdit={() => show(match.id)}
                    />
                  );
                return (
                  <FormSection
                    key={match.id}
                    title={name}
                    part={match.id}
                    small
                  >
                    <MatchPlaceFields
                      value={match}
                      errors={{
                        date: errors[`${match.id}.date`],
                        kickoff: errors[`${match.id}.kickoff`],
                        field: errors[`${match.id}.field`],
                        opponent: errors[`${match.id}.opponent`],
                      }}
                      conflicting={
                        conflict?.conflicts.some(
                          ({ match_number }) => match_number === index + 1,
                        )
                          ? movedFields(before.matches[index]!, match)
                          : []
                      }
                      min={event?.starts_on}
                      max={event?.ends_on}
                      onChange={(update) => changeMatch(match.id, update)}
                    />
                    {isTeam ? (
                      <SelectInput
                        label="Content format"
                        options={service?.content_formats ?? []}
                        value={match.content_format}
                        error={errors[`${match.id}.content_format`]}
                        onChange={(content_format) =>
                          changeMatch(match.id, {
                            content_format:
                              content_format as Match['content_format'],
                          })
                        }
                      />
                    ) : (
                      <SelectInput
                        label="Video format"
                        options={service?.video_formats ?? []}
                        value={match.video_format}
                        error={errors[`${match.id}.video_format`]}
                        onChange={(video_format) =>
                          changeMatch(match.id, {
                            video_format: video_format as Match['video_format'],
                          })
                        }
                      />
                    )}
                    <NoteField
                      value={match.note}
                      error={errors[`${match.id}.note`]}
                      onChange={(note) => changeMatch(match.id, { note })}
                    />
                  </FormSection>
                );
              })}
            </div>
          </FormSection>
          {isTeam ? (
            <FormSection title="Team">
              <Pair>
                <TextInput
                  label="Team / Club name *"
                  maxLength={100}
                  value={fields.team.name}
                  error={errors['team.name']}
                  onChange={(name) => changeTeam({ name })}
                />
                <SelectInput
                  label="Age group *"
                  options={ageGroups}
                  value={fields.team.age_group}
                  error={errors['team.age_group']}
                  onChange={(age_group) => changeTeam({ age_group })}
                />
              </Pair>
            </FormSection>
          ) : (
            <FormSection
              title={fields.players.length > 1 ? 'Players' : 'Player'}
            >
              <div className="flex flex-col gap-3">
                {fields.players.map((player, index) => {
                  const name = `Player ${index + 1}`;
                  if (!open.includes(player.id))
                    return phone ? (
                      <SavedCard
                        key={player.id}
                        title={name}
                        facts={[
                          { label: 'Name', value: player.name },
                          { label: 'Club / team', value: player.club_team },
                          { label: 'League', value: player.league },
                          { label: 'Position', value: player.position },
                          { label: 'Age group', value: player.age_group },
                          { label: 'Jersey', value: player.jersey },
                        ]}
                        onEdit={() => show(player.id)}
                      />
                    ) : (
                      <FoldedLine
                        key={player.id}
                        name={name}
                        facts={[
                          player.name,
                          player.club_team,
                          player.age_group,
                        ]}
                        onEdit={() => show(player.id)}
                      />
                    );
                  const form = (
                    <PlayerFields
                      key={player.id}
                      player={player}
                      options={options}
                      errorOf={(field) => errors[`${player.id}.${field}`]}
                      onChange={(update) => changePlayer(player.id, update)}
                    />
                  );
                  return fields.players.length > 1 ? (
                    <FormSection key={player.id} title={name} small>
                      {form}
                    </FormSection>
                  ) : (
                    form
                  );
                })}
              </div>
            </FormSection>
          )}
          <div className="rounded-lg bg-canvas px-3.5 py-3 text-[13px] leading-4 text-body max-md:py-3.5 max-md:leading-[18px]">
            <p className="font-medium text-ink">
              Service, add-ons, number of matches and price can’t be changed
              here.
            </p>
            <p className="mt-1">
              To change them, cancel this booking and ask the customer to book
              again. Saving rechecks the schedule for conflicts.
            </p>
          </div>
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

const sentIds = (body?: BookingChanges) => ({
  matches: (body?.matches ?? []).map(({ id }) => id),
  players: (body?.players ?? []).map(({ id }) => id),
});

/** What the admin changed about where and when a match is. */
const movedFields = (before: MatchPlace, after: MatchPlace) =>
  (['date', 'kickoff', 'field'] as const).filter(
    (name) => before[name] !== after[name],
  );

/** The card of a folded match on a phone (Figma 22a – Mobile). */
function matchFacts(
  match: Match,
  booking: BookingDetail,
  players: Player[],
  service: ReturnType<typeof findService>,
) {
  // What cannot be changed here: who is in it, the add-on and the price.
  const saved = booking.matches.find(({ id }) => id === match.id)!;
  const isTeam = booking.coverage === 'whole_team';
  const addOn = saved.add_on
    ? saved.add_on === 'instagram_carousel'
      ? 'Instagram Carousel'
      : 'Yes'
    : null;
  const formats = isTeam ? service?.content_formats : service?.video_formats;
  const format = isTeam ? match.content_format : match.video_format;
  const total = money(matchTotal(saved));
  return [
    { label: 'Date', value: match.date && dateFieldLabel(match.date, true) },
    { label: 'Kickoff', value: match.kickoff && timeFieldLabel(match.kickoff) },
    { label: 'Field', value: match.field },
    { label: 'Opponent', value: match.opponent },
    {
      label: isTeam ? 'Content format' : 'Video format',
      value:
        (formats?.find(({ value }) => value === format)?.label ?? format) ||
        '—',
    },
    isTeam
      ? { label: 'Publication', value: addOn ?? 'No' }
      : { label: 'Add-ons', value: addOn ?? 'None' },
    ...(isTeam
      ? []
      : [
          {
            label: 'Players',
            value: players
              .filter(({ id }) => saved.player_ids.includes(id))
              .map(({ name }) => name)
              .join(', '),
          },
        ]),
    {
      label: 'Price',
      value:
        isTeam || saved.add_on
          ? total
          : `${saved.player_count ?? 1} × ${money(saved.rate_cents)} = ${total}`,
    },
    ...(match.note ? [{ label: 'Note', value: match.note, wide: true }] : []),
  ];
}

/** "Match 2 · Sat, Oct 17 · 3:30 PM · Field 6", and Edit to open it. */
function FoldedLine({
  name,
  facts,
  onEdit,
}: {
  name: string;
  facts: string[];
  onEdit: () => void;
}) {
  return (
    <div className="flex items-center justify-between gap-3 rounded-lg border border-line p-3 text-sm leading-[17px]">
      <p className="min-w-0 truncate">
        {[name, ...facts].filter(Boolean).join(' · ')}
      </p>
      <button
        type="button"
        aria-label={`Edit ${name}`}
        onClick={onEdit}
        className="-m-2 shrink-0 cursor-pointer rounded p-2 font-medium hover:underline focus-visible:outline-2 focus-visible:outline-ink"
      >
        Edit
      </button>
    </div>
  );
}

function PlayerFields({
  player,
  options,
  errorOf,
  onChange,
}: {
  player: Player;
  options?: FormOptions;
  errorOf: (field: keyof Player) => string | undefined;
  onChange: (change: Partial<Player>) => void;
}) {
  return (
    <div data-part={player.id} className="flex flex-col gap-3">
      <TextInput
        label="Player name *"
        maxLength={100}
        value={player.name}
        error={errorOf('name')}
        onChange={(name) => onChange({ name })}
      />
      <SelectInput
        label="League / Competition *"
        options={options?.leagues ?? []}
        value={player.league}
        error={errorOf('league')}
        onChange={(league) => onChange({ league })}
      />
      <Pair>
        <TextInput
          label="Club / team *"
          maxLength={100}
          value={player.club_team}
          error={errorOf('club_team')}
          onChange={(club_team) => onChange({ club_team })}
        />
        <SelectInput
          label="Age group *"
          options={options?.age_groups ?? []}
          value={player.age_group}
          error={errorOf('age_group')}
          onChange={(age_group) => onChange({ age_group })}
        />
      </Pair>
      <Pair>
        <TextInput
          label="Jersey *"
          maxLength={10}
          value={player.jersey}
          error={errorOf('jersey')}
          onChange={(jersey) => onChange({ jersey })}
        />
        <SelectInput
          label="Position *"
          options={options?.positions ?? []}
          value={player.position}
          error={errorOf('position')}
          onChange={(position) => onChange({ position })}
        />
      </Pair>
    </div>
  );
}
