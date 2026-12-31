import { useEffect, useId, useRef, useState, type FormEvent } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useLocation, useNavigate } from 'react-router';
import {
  bookingFormQueries,
  conflictOf,
  createBooking,
  formErrors,
  quoteKey,
  withoutBlanks,
  type FormOptions,
  type NewBooking,
  type QuoteBody,
  type SentIds,
} from '@/api/booking-form';
import { bookingsKey } from '@/api/bookings';
import { ApiError, errorMessage, fieldErrors } from '@/api/errors';
import alertIcon from '@/assets/admin/icon-alert-red.svg';
import {
  AddButton,
  bookingDrawerClass,
  CardButton,
  DateField,
  FormSection,
  MatchPlaceFields,
  NoteField,
  Pair,
  SavedCard,
  SelectInput,
  TextInput,
  useFocusPart,
} from '@/components/booking-fields';
import { Drawer } from '@/components/drawer';
import { checkboxClass, radioClass } from '@/components/form-field';
import { Banner } from '@/components/request-banner';
import { useToast } from '@/components/toast';
import { cn } from '@/lib/cn';
import {
  dateFieldLabel,
  money,
  parseMoney,
  timeFieldLabel,
} from '@/lib/format';
import { useSettled } from '@/lib/use-settled';

type Service = FormOptions['services'][number];

const newPlayer = () => ({
  id: crypto.randomUUID(),
  name: '',
  club_team: '',
  league: '',
  position: '',
  age_group: '',
  jersey: '',
});
type Player = ReturnType<typeof newPlayer>;

const newMatch = () => ({
  id: crypto.randomUUID(),
  date: '',
  kickoff: '',
  field: '',
  opponent: '',
  note: '',
  /** The one add-on of the service: the carousel, or the publication of Team Coverage. */
  has_add_on: false,
  video_format: '',
  content_format: '',
  /** The players who are not in this match, so a player who is added later is in it. */
  without: [] as string[],
});
type Match = ReturnType<typeof newMatch>;

const emptyForm = () => ({
  customer: { name: '', email: '', phone: '', relationship: '' },
  event_id: '',
  service: '',
  players: [newPlayer()],
  team: { name: '', age_group: '' },
  matches: [newMatch()],
  payment: {
    type: 'deposit_link' as NewBooking['payment']['type'],
    /** As typed. Null: the deposit, also when it changes. */
    amount: null as string | null,
    /** Null: today. */
    paid_on: null as string | null,
    method: '',
    reference: '',
  },
});
type Form = ReturnType<typeof emptyForm>;

const playersIn = (match: Match, players: Player[]) =>
  // One player is in every match: then there is nothing to choose.
  players.length > 1
    ? players.filter(({ id }) => !match.without.includes(id))
    : players;

/** The first one is chosen until the admin chooses. The carousel service has only one. */
const videoFormatOf = (match: Match, service?: Service) => {
  const formats = service?.video_formats ?? [];
  return (
    formats.find(({ value }) => value === match.video_format) ?? formats[0]
  );
};

/** What the price depends on. Null while there is no service. */
function toQuoteBody(form: Form, service?: Service) {
  if (!service) return null;
  return withoutBlanks({
    service: service.value,
    event_id: form.event_id,
    ...(service.form === 'team'
      ? { team: form.team }
      : {
          players: form.players.map(({ club_team, age_group }) => ({
            club_team,
            age_group,
          })),
        }),
    matches: form.matches.map((match) => ({
      date: match.date,
      kickoff: match.kickoff,
      field: match.field,
      ...priceChoices(match, form, service),
    })),
  }) as QuoteBody;
}

/** The choices of a match that change its price. */
const priceChoices = (match: Match, { players }: Form, service?: Service) => ({
  ...(match.has_add_on && { add_on: service?.add_on?.value }),
  // 1 is the first player. Left out: all of them.
  ...(service?.form !== 'team' &&
    players.length > 1 && {
      player_numbers: playersIn(match, players).map(
        (player) => players.indexOf(player) + 1,
      ),
    }),
});

function toBody(form: Form, service: Service | undefined, payment: object) {
  return withoutBlanks({
    customer: form.customer,
    event_id: form.event_id,
    service: form.service,
    ...(service?.form === 'team'
      ? { team: form.team }
      : {
          players: form.players.map((player) => ({ ...player, id: undefined })),
        }),
    matches: form.matches.map((match) => ({
      date: match.date,
      kickoff: match.kickoff,
      field: match.field,
      opponent: match.opponent,
      note: match.note,
      ...(service?.form === 'team'
        ? { content_format: match.content_format }
        : { video_format: videoFormatOf(match, service)?.value }),
      ...priceChoices(match, form, service),
    })),
    payment,
  }) as unknown as NewBooking;
}

const isFilledIn = (fields: object) =>
  Object.values(fields).every((value) => value !== '');
const isMatchReady = (match: Match, form: Form, service?: Service) =>
  isFilledIn([match.date, match.kickoff, match.field, match.opponent]) &&
  (service?.form === 'team'
    ? match.content_format !== ''
    : playersIn(match, form.players).length > 0);

/** Figma 22e to 22e3, over the list of requests. On a phone a sheet, 40px from the top. */
export function NewBookingDrawer() {
  const toast = useToast();
  const navigate = useNavigate();
  const { search } = useLocation();
  const queryClient = useQueryClient();
  const formId = useId();
  const formRef = useRef<HTMLFormElement>(null);
  const bannerRef = useRef<HTMLDivElement>(null);

  const [form, setForm] = useState(emptyForm);
  /** The customer, players and matches that are folded to a card. */
  const [folded, setFolded] = useState<string[]>([]);
  const focusPart = useFocusPart(formRef);
  // The same for every try, so a repeated call makes one booking and sends one email.
  const [idempotencyKey] = useState(() => crypto.randomUUID());
  const [openedAt] = useState(() => new Date());

  const options = useQuery(bookingFormQueries.options());
  const service = options.data?.services.find(
    ({ value }) => value === form.service,
  );
  const event = options.data?.events.find(({ id }) => id === form.event_id);
  const isTeam = service?.form === 'team';

  const typed = JSON.stringify(toQuoteBody(form, service));
  const settled = useSettled(typed, 300);
  const quote = useQuery(
    bookingFormQueries.quote(JSON.parse(settled) as QuoteBody | null),
  );
  /** The price on the screen is the price of what is typed. */
  const isCurrent = typed === settled && !quote.isPlaceholderData;

  const save = useMutation({
    mutationFn: ({ body }: { body: NewBooking; sent: SentIds }) =>
      createBooking(body),
    onSuccess: ({ message, email_sent }) => {
      toast(message, email_sent === false ? 'error' : 'success');
      void queryClient.invalidateQueries({ queryKey: bookingsKey });
      // All requests, where the new one is at the top (Figma 22f).
      void navigate('/booking-requests', { replace: true });
    },
    onError: (error, { sent }) => {
      const wrong = Object.keys(formErrors(error, sent)).map(
        (path) => path.split('.')[0]!,
      );
      setFolded((now) => now.filter((id) => !wrong.includes(id)));
      // The schedule or the prices have changed since the quote.
      if (error instanceof ApiError && error.status === 409)
        void queryClient.invalidateQueries({ queryKey: quoteKey });
    },
  });

  const refused = conflictOf(save.error);
  const conflict = refused ?? quote.data?.conflict ?? null;
  const errors: Partial<Record<string, string>> = {
    ...formErrors(save.error, save.variables?.sent),
    ...(save.error instanceof ApiError &&
      save.error.code === 'amount_mismatch' && {
        'payment.amount_cents': save.error.message,
      }),
  };
  const ids = [...form.players, ...form.matches].map(({ id }) => id);
  const hasPlace = (path: string) =>
    path.includes('.') || ['event_id', 'service', ...ids].includes(path);
  // Not about a field shown here, such as when the server cannot be reached.
  const otherError =
    save.error && !refused && !Object.keys(errors).some(hasPlace)
      ? (Object.values(errors)[0] ?? errorMessage(save.error))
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

  function change(update: Partial<Form> | ((now: Form) => Partial<Form>)) {
    setForm((now) => ({
      ...now,
      ...(typeof update === 'function' ? update(now) : update),
    }));
    // "Create anyway" is for the conflict on the screen only: after a change it is checked again.
    if (save.error && Object.keys(fieldErrors(save.error)).length === 0)
      save.reset();
  }
  const changeCustomer = (update: Partial<Form['customer']>) =>
    change(({ customer }) => ({ customer: { ...customer, ...update } }));
  const changeTeam = (update: Partial<Form['team']>) =>
    change(({ team }) => ({ team: { ...team, ...update } }));
  const changePayment = (update: Partial<Form['payment']>) =>
    change(({ payment }) => ({ payment: { ...payment, ...update } }));
  const changePlayer = (id: string, update: Partial<Player>) =>
    change(({ players }) => ({
      players: players.map((player) =>
        player.id === id ? { ...player, ...update } : player,
      ),
    }));
  const changeMatch = (id: string, update: Partial<Match>) =>
    change(({ matches }) => ({
      matches: matches.map((match) =>
        match.id === id ? { ...match, ...update } : match,
      ),
    }));

  /** Adds a player or a match, and folds every part that is filled in (Figma 22e1). */
  function add(list: 'players' | 'matches') {
    const added = list === 'players' ? newPlayer() : newMatch();
    change((now) => ({ [list]: [...now[list], added] }));
    const ready = [
      isFilledIn(form.customer) && 'customer',
      ...form.players.map((player) => isFilledIn(player) && player.id),
      ...form.matches.map(
        (match) => isMatchReady(match, form, service) && match.id,
      ),
    ].filter((id) => id !== false);
    const hasError = (id: string) =>
      Object.keys(errors).some((path) => path.split('.')[0] === id);
    setFolded(ready.filter((id) => !hasError(id)));
    focusPart(added.id);
  }
  function unfold(id: string) {
    setFolded((now) => now.filter((other) => other !== id));
    focusPart(id);
  }

  // The day where the match is: the admin's own day can already be tomorrow there.
  const today = new Intl.DateTimeFormat('en-CA', {
    timeZone: event?.time_zone,
  }).format(openedAt);
  const isOutside = form.payment.type === 'outside_stripe';
  const amount =
    form.payment.amount ?? (quote.data ? money(quote.data.deposit_cents) : '');
  const paidOn = form.payment.paid_on ?? today;

  function onSubmit(submitted: FormEvent) {
    submitted.preventDefault();
    if (save.isPending) return;
    const { type, method, reference } = form.payment;
    const body = toBody(
      form,
      service,
      isOutside
        ? {
            type,
            amount_cents: parseMoney(amount) ?? undefined,
            paid_on: paidOn,
            method,
            reference,
          }
        : { type },
    );
    save.mutate({
      body: {
        ...body,
        // The price the admin sees. The API refuses another one, so 0 when none is shown yet.
        expected_total_cents: quote.data?.total_cents ?? 0,
        // Only when the conflict on the screen is about what is typed.
        ...((refused || (conflict && isCurrent)) && {
          confirm_conflicts: true,
        }),
        idempotency_key: idempotencyKey,
      },
      sent: {
        matches: form.matches.map(({ id }) => id),
        players: form.players.map(({ id }) => id),
      },
    });
  }

  const labelOf = (
    list: { value: string; label: string }[] | undefined,
    value: string,
  ) => list?.find((option) => option.value === value)?.label ?? value;

  const { customer } = form;
  const deposit = quote.data && money(quote.data.deposit_cents);
  const isCustomerFolded = folded.includes('customer');
  const hasChoiceOfPlayers = !isTeam && form.players.length > 1;
  const hasPlayerCards =
    hasChoiceOfPlayers || (!isTeam && folded.includes(form.players[0]!.id));
  return (
    <Drawer
      title="New booking"
      confirmLabel={
        conflict
          ? 'Create anyway'
          : isOutside
            ? 'Create & record payment'
            : 'Create booking'
      }
      formId={formId}
      loading={save.isPending}
      phoneSheet
      className={bookingDrawerClass}
      onClose={() =>
        void navigate(
          { pathname: '/booking-requests', search },
          { replace: true },
        )
      }
    >
      <form id={formId} ref={formRef} noValidate onSubmit={onSubmit}>
        {/* Nothing can be changed while it is being saved. */}
        <fieldset
          disabled={save.isPending}
          className="flex min-w-0 flex-col gap-7"
        >
          {isCustomerFolded ? (
            <SavedCard
              title="Customer"
              facts={[
                { label: 'Name', value: customer.name },
                { label: 'Phone', value: customer.phone },
                { label: 'Email', value: customer.email },
                {
                  label: 'Relationship',
                  value: labelOf(
                    options.data?.relationships,
                    customer.relationship,
                  ),
                },
              ]}
              onEdit={() => unfold('customer')}
            />
          ) : (
            <FormSection title="Customer" part="customer">
              <div className="flex flex-col gap-3">
                <TextInput
                  label="Name *"
                  maxLength={100}
                  value={customer.name}
                  error={errors['customer.name']}
                  onChange={(name) => changeCustomer({ name })}
                />
                {/* 22e2 – Mobile. */}
                <Pair stacked={isTeam}>
                  <TextInput
                    label="Email *"
                    type="email"
                    maxLength={254}
                    value={customer.email}
                    error={errors['customer.email']}
                    onChange={(email) => changeCustomer({ email })}
                  />
                  <TextInput
                    label="Phone *"
                    type="tel"
                    maxLength={25}
                    value={customer.phone}
                    error={errors['customer.phone']}
                    onChange={(phone) => changeCustomer({ phone })}
                  />
                </Pair>
                <SelectInput
                  label={`Relationship to ${isTeam ? 'team' : 'player(s)'} *`}
                  placeholder="Select relationship"
                  options={options.data?.relationships ?? []}
                  value={customer.relationship}
                  error={errors['customer.relationship']}
                  onChange={(relationship) => changeCustomer({ relationship })}
                />
              </div>
            </FormSection>
          )}

          <FormSection
            title="Booking"
            className={cn(
              hasPlayerCards && 'gap-3!',
              isCustomerFolded && '-mt-2',
            )}
          >
            <div className="flex flex-col gap-3">
              <Pair>
                <SelectInput
                  label="Event *"
                  placeholder="Select event"
                  options={(options.data?.events ?? []).map(({ id, name }) => ({
                    value: id,
                    label: name,
                  }))}
                  value={form.event_id}
                  error={
                    errors.event_id ??
                    (options.error ? errorMessage(options.error) : undefined)
                  }
                  onChange={(event_id) => change({ event_id })}
                />
                <SelectInput
                  label="Service *"
                  placeholder="Select service"
                  options={options.data?.services ?? []}
                  value={form.service}
                  error={errors.service}
                  onChange={(value) =>
                    value !== form.service &&
                    change(({ matches }) => ({
                      service: value,
                      // Each service has its own add-on, at its own price.
                      matches: matches.map((match) => ({
                        ...match,
                        has_add_on: false,
                      })),
                    }))
                  }
                />
              </Pair>
              {isTeam && (
                <Pair>
                  <TextInput
                    label="Team / Club name *"
                    maxLength={100}
                    value={form.team.name}
                    error={errors['team.name']}
                    onChange={(name) => changeTeam({ name })}
                  />
                  <SelectInput
                    label="Age group *"
                    placeholder="Select"
                    options={options.data?.age_groups ?? []}
                    value={form.team.age_group}
                    error={errors['team.age_group']}
                    onChange={(age_group) => changeTeam({ age_group })}
                  />
                </Pair>
              )}
            </div>
            {!isTeam && (
              <div
                className={cn(
                  'flex flex-col',
                  // One player continues the fields above (Figma 22e).
                  hasPlayerCards ? 'mt-2 gap-5' : '-mt-1 gap-3 max-md:gap-5',
                )}
              >
                {form.players.map((player, index) => (
                  <PlayerPart
                    key={player.id}
                    title={`Player ${index + 1}`}
                    player={player}
                    options={options.data}
                    isFolded={folded.includes(player.id)}
                    isOnly={form.players.length === 1}
                    errorOf={(field) => errors[`${player.id}.${field}`]}
                    error={errors[player.id]}
                    onChange={(update) => changePlayer(player.id, update)}
                    onEdit={() => unfold(player.id)}
                    onRemove={() =>
                      change(({ players }) => ({
                        players: players.filter(({ id }) => id !== player.id),
                      }))
                    }
                  />
                ))}
                <AddButton
                  label="Add another player"
                  onClick={() => add('players')}
                />
              </div>
            )}
          </FormSection>

          {form.matches.map((match, index) => {
            const title = `Match ${index + 1}`;
            const isOnly = form.matches.length === 1;
            const onRemove = () =>
              change(({ matches }) => ({
                matches: matches.filter(({ id }) => id !== match.id),
              }));
            if (folded.includes(match.id))
              return (
                <SavedCard
                  key={match.id}
                  title={title}
                  dense
                  facts={matchFacts(
                    match,
                    form,
                    service,
                    quote.data?.matches[index]?.price_label,
                  )}
                  onEdit={() => unfold(match.id)}
                  onRemove={isOnly ? undefined : onRemove}
                />
              );
            return (
              <FormSection
                key={match.id}
                title={title}
                part={match.id}
                action={!isOnly && <OpenRemove of={title} onClick={onRemove} />}
              >
                <div className="flex flex-col gap-3">
                  <MatchPlaceFields
                    value={match}
                    errors={{
                      date: errors[`${match.id}.date`],
                      kickoff: errors[`${match.id}.kickoff`],
                      field: errors[`${match.id}.field`],
                      opponent: errors[`${match.id}.opponent`],
                    }}
                    min={event?.starts_on}
                    max={event?.ends_on}
                    onChange={(update) => changeMatch(match.id, update)}
                  />
                  {hasChoiceOfPlayers && (
                    <PlayersInMatch
                      players={form.players}
                      without={match.without}
                      error={errors[`${match.id}.player_numbers`]}
                      onChange={(without) => changeMatch(match.id, { without })}
                    />
                  )}
                  <NoteField
                    value={match.note}
                    error={errors[`${match.id}.note`]}
                    onChange={(note) => changeMatch(match.id, { note })}
                  />
                  <div
                    className={cn(
                      'flex flex-col gap-3',
                      hasChoiceOfPlayers && 'mt-2',
                    )}
                  >
                    <FormatFields
                      match={match}
                      service={service}
                      errorOf={(field) => errors[`${match.id}.${field}`]}
                      onChange={(update) => changeMatch(match.id, update)}
                    />
                  </div>
                </div>
              </FormSection>
            );
          })}
          <div className={hasChoiceOfPlayers ? '-mt-1' : '-mt-4 max-md:-mt-2'}>
            <AddButton
              label="Add another match"
              className="capitalize"
              onClick={() => add('matches')}
            />
          </div>

          {conflict && (
            <div ref={bannerRef} role="alert" className="max-md:px-3">
              <Banner tone="red" icon={alertIcon} title={conflict.title}>
                {conflict.message}
              </Banner>
            </div>
          )}

          <FormSection title="Price" className="border-t border-line pt-7">
            {quote.data ? (
              <dl
                aria-busy={!isCurrent || undefined}
                className={cn(
                  'flex flex-col gap-2 text-sm leading-[17px] transition-opacity max-md:leading-5',
                  !isCurrent && 'opacity-60',
                )}
              >
                {quote.data.lines.map((line) => (
                  <PriceRow
                    key={`${line.match_number}-${line.kind}`}
                    label={line.label}
                    cents={line.amount_cents}
                    className="[&>dt]:text-body"
                  />
                ))}
                {quote.data.show_total && (
                  <PriceRow
                    label="Total"
                    cents={quote.data.total_cents}
                    className="font-semibold [&>dt]:font-medium"
                  />
                )}
                <PriceRow
                  label={`Deposit ${isOutside ? 'paid' : 'due'} (${quote.data.deposit_breakdown})`}
                  cents={quote.data.deposit_cents}
                  className="font-semibold [&>dt]:font-medium"
                />
              </dl>
            ) : (
              <p
                role={quote.error ? 'alert' : undefined}
                className={cn(
                  'text-sm leading-[17px]',
                  quote.error ? 'text-danger' : 'text-muted',
                )}
              >
                {quote.error
                  ? errorMessage(quote.error)
                  : service
                    ? 'Working out the price…'
                    : 'Choose a service to see the price.'}
              </p>
            )}
          </FormSection>

          <FormSection title="Payment">
            <div className="flex flex-col gap-3">
              <PaymentChoice
                label={`Email a ${deposit ? `${deposit} ` : ''}deposit link`}
                checked={!isOutside}
                onChoose={() => changePayment({ type: 'deposit_link' })}
              />
              <PaymentChoice
                label="Record payment received outside Stripe"
                checked={isOutside}
                onChoose={() => changePayment({ type: 'outside_stripe' })}
              />
              {isOutside && (
                <div className="flex flex-col gap-3 pl-[26px]">
                  <Pair>
                    <TextInput
                      label="Amount received *"
                      inputMode="decimal"
                      value={amount}
                      error={errors['payment.amount_cents']}
                      onChange={(text) => changePayment({ amount: text })}
                    />
                    <DateField
                      label="Date received *"
                      max={today}
                      value={paidOn}
                      error={errors['payment.paid_on']}
                      onChange={(paid_on) => changePayment({ paid_on })}
                    />
                  </Pair>
                  <Pair>
                    <SelectInput
                      label="Method *"
                      placeholder="Select method"
                      options={options.data?.payment_methods ?? []}
                      value={form.payment.method}
                      error={errors['payment.method']}
                      onChange={(method) => changePayment({ method })}
                    />
                    <TextInput
                      label="Reference (optional)"
                      maxLength={200}
                      placeholder="e.g. Zelle ref #"
                      value={form.payment.reference}
                      error={errors['payment.reference']}
                      onChange={(reference) => changePayment({ reference })}
                    />
                  </Pair>
                  <p className="text-[13px] leading-[1.4] text-body max-md:text-xs max-md:leading-[18px] max-md:text-[#73736e]">
                    Recorded in Ballbandars only. This payment won’t show in
                    Stripe. The booking is created as Confirmed, no deposit link
                    is sent.
                  </p>
                </div>
              )}
            </div>
          </FormSection>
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

/** The text button beside the title of a part that is open. */
const OpenRemove = (props: { of: string; onClick: () => void }) => (
  <CardButton
    {...props}
    action="Remove"
    className="-my-2 -mr-[15px] border-transparent! underline-offset-2 hover:bg-transparent! hover:underline"
  />
);

function PlayerPart({
  title,
  player,
  options,
  isFolded,
  isOnly,
  errorOf,
  error,
  onChange,
  onEdit,
  onRemove,
}: {
  title: string;
  player: Player;
  options?: FormOptions;
  isFolded: boolean;
  /** The only player: no title, and it cannot be removed. */
  isOnly: boolean;
  errorOf: (field: keyof Player) => string | undefined;
  /** About the player, not a field: "Mia Collins is not in any match." */
  error?: string;
  onChange: (change: Partial<Player>) => void;
  onEdit: () => void;
  onRemove: () => void;
}) {
  if (isFolded)
    return (
      <SavedCard
        title={title}
        facts={[
          { label: 'Name', value: player.name },
          { label: 'Club / team', value: player.club_team },
          { label: 'League', value: player.league },
          { label: 'Position', value: player.position },
          { label: 'Age group', value: player.age_group },
          { label: 'Jersey', value: player.jersey },
        ]}
        onEdit={onEdit}
        onRemove={isOnly ? undefined : onRemove}
      />
    );

  const fields = (
    <div data-part={player.id} className="flex flex-col gap-3">
      <Pair>
        <TextInput
          label="Player name *"
          maxLength={100}
          value={player.name}
          error={errorOf('name')}
          onChange={(name) => onChange({ name })}
        />
        <TextInput
          label="Club / team *"
          maxLength={100}
          value={player.club_team}
          error={errorOf('club_team')}
          onChange={(club_team) => onChange({ club_team })}
        />
      </Pair>
      <Pair>
        <SelectInput
          label="League / Competition *"
          placeholder="Select league"
          options={options?.leagues ?? []}
          value={player.league}
          error={errorOf('league')}
          onChange={(league) => onChange({ league })}
        />
        <SelectInput
          label="Position *"
          placeholder="Select position"
          options={options?.positions ?? []}
          value={player.position}
          error={errorOf('position')}
          onChange={(position) => onChange({ position })}
        />
      </Pair>
      <Pair>
        <SelectInput
          label="Age group *"
          placeholder="Select"
          options={options?.age_groups ?? []}
          value={player.age_group}
          error={errorOf('age_group')}
          onChange={(age_group) => onChange({ age_group })}
        />
        <TextInput
          label="Jersey *"
          maxLength={10}
          value={player.jersey}
          error={errorOf('jersey')}
          onChange={(jersey) => onChange({ jersey })}
        />
      </Pair>
      {error && (
        <p role="alert" className="text-[13px] leading-4 text-danger">
          {error}
        </p>
      )}
    </div>
  );
  if (isOnly) return fields;
  return (
    <FormSection
      title={title}
      action={<OpenRemove of={title} onClick={onRemove} />}
    >
      {fields}
    </FormSection>
  );
}

/** "Players in this match", from two players on (Figma 22e1). */
function PlayersInMatch({
  players,
  without,
  error,
  onChange,
}: {
  players: Player[];
  without: string[];
  error?: string;
  onChange: (without: string[]) => void;
}) {
  const errorId = useId();
  return (
    <fieldset
      aria-describedby={error ? errorId : undefined}
      className="my-2 min-w-0"
    >
      <legend className="mb-3 text-[13px] leading-4 font-medium">
        Players in this match *
      </legend>
      <div className="flex flex-wrap gap-2">
        {players.map(({ id, name }, index) => {
          const checked = !without.includes(id);
          return (
            <label
              key={id}
              className="flex max-w-full cursor-pointer items-center gap-2 rounded-lg border border-line py-2 pr-3 pl-2.5 text-sm leading-[17px] has-checked:border-ink has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-ink max-md:leading-5 max-md:not-has-checked:border-[#deded9]"
            >
              <input
                type="checkbox"
                checked={checked}
                aria-invalid={error ? true : undefined}
                onChange={() =>
                  onChange(
                    checked
                      ? [...without, id]
                      : without.filter((other) => other !== id),
                  )
                }
                className={checkboxClass}
              />
              <span className="truncate">{name || `Player ${index + 1}`}</span>
            </label>
          );
        })}
      </div>
      {error && (
        <p id={errorId} className="mt-1.5 text-[13px] leading-4 text-danger">
          {error}
        </p>
      )}
    </fieldset>
  );
}

/** What is made of a match: it depends on the service (Figma 22e and 22e2). */
function FormatFields({
  match,
  service,
  errorOf,
  onChange,
}: {
  match: Match;
  service?: Service;
  errorOf: (field: string) => string | undefined;
  onChange: (change: Partial<Match>) => void;
}) {
  const addOn = service?.add_on;
  const addOnField = (label: string, none: string) =>
    addOn && (
      <SelectInput
        label={label}
        options={[
          { value: '', label: none },
          { value: addOn.value, label: addOn.option_label },
        ]}
        value={match.has_add_on ? addOn.value : ''}
        error={errorOf('add_on')}
        onChange={(value) => onChange({ has_add_on: value !== '' })}
      />
    );

  if (service?.form === 'team')
    return (
      <>
        <SelectInput
          label="Content format *"
          placeholder="Select format"
          options={service.content_formats}
          value={match.content_format}
          error={errorOf('content_format')}
          onChange={(content_format) => onChange({ content_format })}
        />
        {addOnField('Ballbandars Instagram Publication', 'No')}
      </>
    );
  const videoFormat = (
    <SelectInput
      label="Video format"
      placeholder="Choose a service first"
      options={service?.video_formats ?? []}
      value={videoFormatOf(match, service)?.value ?? ''}
      error={errorOf('video_format')}
      onChange={(video_format) => onChange({ video_format })}
    />
  );
  // Only Player Highlights has an add-on.
  return addOn ? (
    // Room for "Instagram Carousel" beside "9:16 · Vertical". The smallest phones stack them.
    <Pair className="max-[430px]:grid-cols-[11fr_9fr] max-[430px]:gap-x-2 max-[374px]:grid-cols-1 max-[430px]:[&_button]:px-2.5">
      {addOnField('Add-ons', 'None')}
      {videoFormat}
    </Pair>
  ) : (
    videoFormat
  );
}

/** The card of a match that is filled in (Figma 22e1). */
function matchFacts(
  match: Match,
  form: Form,
  service: Service | undefined,
  /** "2 × $200 = $400", from the quote. */
  price = '…',
) {
  const addOn = service?.add_on;
  const content = service?.content_formats.find(
    ({ value }) => value === match.content_format,
  );
  return [
    { label: 'Date', value: dateFieldLabel(match.date, true) },
    { label: 'Kickoff', value: timeFieldLabel(match.kickoff) },
    { label: 'Field', value: match.field },
    { label: 'Opponent', value: match.opponent },
    ...(service?.form === 'team'
      ? [
          { label: 'Content format', value: content?.label ?? '—' },
          {
            label: 'Publication',
            value: (match.has_add_on && addOn?.option_label) || 'No',
          },
        ]
      : [
          {
            label: 'Video format',
            value: videoFormatOf(match, service)?.label ?? '—',
          },
          {
            label: 'Add-ons',
            value: (match.has_add_on && addOn?.option_label) || 'None',
          },
          {
            label: 'Players',
            value: playersIn(match, form.players)
              .map(({ name }) => name)
              .join(', '),
          },
        ]),
    { label: 'Price', value: price },
    ...(match.note ? [{ label: 'Note', value: match.note, wide: true }] : []),
  ];
}

const PriceRow = ({
  label,
  cents,
  className,
}: {
  label: string;
  cents: number;
  className?: string;
}) => (
  <div className={cn('flex justify-between gap-4', className)}>
    <dt className="min-w-0">{label}</dt>
    <dd>{money(cents)}</dd>
  </div>
);

const PaymentChoice = ({
  label,
  checked,
  onChoose,
}: {
  label: string;
  checked: boolean;
  onChoose: () => void;
}) => (
  <label className="flex w-fit cursor-pointer items-center gap-2 rounded-xs text-sm leading-[18px] font-medium has-focus-visible:outline-2 has-focus-visible:outline-offset-4 has-focus-visible:outline-ink max-md:leading-5">
    <input
      type="radio"
      name="payment"
      checked={checked}
      onChange={onChoose}
      className={radioClass}
    />
    {label}
  </label>
);
