import {
  createContext,
  use,
  useEffect,
  useId,
  useState,
  type ReactNode,
} from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { bookingsKey } from '@/api/bookings';
import { ApiError, errorMessage } from '@/api/errors';
import {
  pricingCheckKey,
  pricingQueries,
  publishedValue,
  publishPricing,
  toDraft,
  type Pricing,
  type PricingCheck,
  type PricingEdits,
} from '@/api/pricing';
import { PageHeading } from '@/components/app-shell';
import { compactButtonClass } from '@/components/button';
import { ChangeBar } from '@/components/change-bar';
import { FilterChips } from '@/components/filter-chips';
import { QueryMessage } from '@/components/query-message';
import { Switch } from '@/components/switch';
import { useToast } from '@/components/toast';
import { cn } from '@/lib/cn';
import { money, parseMoney } from '@/lib/format';
import { usePhone } from '@/lib/use-phone';
import { useSettled } from '@/lib/use-settled';

const description =
  'Change prices here. The booking page updates when you publish. Confirmed bookings keep their price.';

/** Figma 21 to 21c */
export function PricingPage() {
  const pricing = useQuery(pricingQueries.published());
  // A new number is a new form: Cancel and publishing both drop what was typed.
  const [formNumber, setFormNumber] = useState(0);

  if (pricing.data)
    return (
      <PricingForm
        key={formNumber}
        published={pricing.data}
        onDone={() => setFormNumber((n) => n + 1)}
      />
    );
  return (
    <div className="flex flex-col gap-4">
      <Heading>
        <button type="button" disabled className={compactButtonClass.publish}>
          Save & publish
        </button>
      </Heading>
      <div className="rounded-2xl bg-white">
        <QueryMessage query={pricing} empty="" />
      </div>
    </div>
  );
}

/** The title, and the buttons on its right. A phone has them at the bottom of the page. */
const Heading = ({ children }: { children: ReactNode }) => (
  <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3 max-md:pb-2">
    <PageHeading title="Pricing & rules" wide>
      {description}
    </PageHeading>
    <div className="flex gap-2 max-md:hidden">{children}</div>
  </div>
);

type Form = {
  /** What a field shows: "220", "48" or whether a switch is on. */
  valueOf: (path: string) => string | boolean;
  /** Changed, and not saved yet (green in Figma 21a). */
  isEdited: (path: string) => boolean;
  /** "Max $199" */
  hintOf: (path: string) => string | undefined;
  change: (path: string, value: string | boolean) => void;
};
const FormContext = createContext<Form | null>(null);
const useForm = () => use(FormContext)!;

const PLAYER_HIGHLIGHTS = 'individual_services.player_highlights.price_cents';

/** Whole dollars as typed: 22000 is "220". */
const dollars = (cents: number) => String(cents / 100);

function PricingForm({
  published,
  onDone,
}: {
  published: Pricing;
  onDone: () => void;
}) {
  const phone = usePhone();
  const toast = useToast();
  const queryClient = useQueryClient();
  // With the prices the admin started from: the API refuses to publish over someone else's.
  const [edited, setEdited] = useState<{
    base: Pricing;
    edits: PricingEdits;
  }>();
  const base = edited?.base ?? published;
  const edits = edited?.edits ?? {};

  const draft = toDraft(base, edits);
  const draftText = JSON.stringify(draft);
  const isChanged = draftText !== JSON.stringify(toDraft(base, {}));
  const isSettled = useSettled(draftText, 300) === draftText;
  const check = useQuery(
    pricingQueries.check(isChanged && isSettled ? draft : null),
  );
  const result = isChanged ? check.data : undefined;
  const isCurrent = isSettled && !check.isPlaceholderData;

  const publish = useMutation({
    mutationFn: publishPricing,
    onSuccess: ({ message, pricing }) => {
      toast(message);
      queryClient.setQueryData(pricingQueries.published().queryKey, pricing);
      // The conflict rules and the prices are in the lists, the schedule and New booking.
      void queryClient.invalidateQueries({ queryKey: bookingsKey });
      onDone();
    },
    onError: () => queryClient.invalidateQueries({ queryKey: pricingCheckKey }),
  });
  const isOutOfDate =
    publish.error instanceof ApiError &&
    publish.error.code === 'pricing_out_of_date';
  const canPublish =
    isChanged &&
    isCurrent &&
    !isOutOfDate &&
    Boolean(result?.valid && result.has_changes) &&
    !publish.isPending;

  const form: Form = {
    valueOf: (path) => {
      const value = edits[path] ?? publishedValue(base, path);
      if (typeof value !== 'number') return value;
      return path.endsWith('_cents') ? dollars(value) : String(value);
    },
    isEdited: (path) => {
      const value = edits[path];
      if (value === undefined || typeof value === 'boolean') return false;
      const now = path.endsWith('_cents')
        ? parseMoney(value)
        : value === ''
          ? null
          : Number(value);
      return now !== publishedValue(base, path);
    },
    hintOf: (path) => result?.errors.find(({ field }) => field === path)?.hint,
    change: (path, value) => {
      setEdited({ base, edits: { ...edits, [path]: value } });
      if (!isOutOfDate) publish.reset();
    },
  };

  const save = (
    <button
      type="button"
      disabled={!canPublish}
      aria-busy={publish.isPending || undefined}
      onClick={() => publish.mutate(draft)}
      className={compactButtonClass.publish}
    >
      Save & publish
    </button>
  );

  return (
    <FormContext value={form}>
      {/* Room under the last card for the bar. */}
      <div
        className={cn('flex flex-col gap-4', isChanged && 'pb-20 max-md:pb-28')}
      >
        <Heading>
          {/* Not while something needs fixing (Figma 21c): the bar has Cancel. */}
          {isChanged && !result?.error_summary && (
            <button
              type="button"
              disabled={publish.isPending}
              onClick={onDone}
              className={compactButtonClass.ghost}
            >
              Cancel
            </button>
          )}
          {save}
        </Heading>
        {phone && <SectionTabs />}
        {/* Nothing can be changed while it is being published. */}
        <fieldset
          disabled={publish.isPending}
          className="grid min-w-0 items-start gap-4 xl:grid-cols-[minmax(0,1fr)_450px]"
        >
          <div className="flex min-w-0 flex-col gap-4">
            <ServiceCards />
          </div>
          <div className="flex min-w-0 flex-col gap-4">
            <RuleCards />
          </div>
        </fieldset>
        {/* Once something changes, the bar has it (Figma 21 v3 and v3a – Mobile). */}
        {phone && !isChanged && (
          <button
            type="button"
            disabled
            className={cn(
              compactButtonClass.publish,
              'h-11 w-fit disabled:text-ink!',
            )}
          >
            Save & publish
          </button>
        )}
      </div>
      {isChanged && (
        <ChangeBar
          {...changeText(
            result,
            isOutOfDate ? publish.error : (check.error ?? publish.error),
          )}
          action={
            isOutOfDate ? (
              <button
                type="button"
                onClick={() => {
                  void queryClient.invalidateQueries({
                    queryKey: pricingQueries.published().queryKey,
                  });
                  onDone();
                }}
                className={compactButtonClass.primary}
              >
                Reload prices
              </button>
            ) : check.error && isCurrent ? (
              <button
                type="button"
                onClick={() => void check.refetch()}
                className={compactButtonClass.primary}
              >
                Try again
              </button>
            ) : (
              save
            )
          }
          isSaving={publish.isPending}
          onCancel={onDone}
        />
      )}
    </FormContext>
  );
}

/** What the bar says (Figma 21a), and what needs fixing (21c). */
function changeText(
  result: PricingCheck | undefined,
  /** A call failed, or someone else has published. */
  error: Error | null,
) {
  if (error) return { summary: 'Not published', detail: errorMessage(error) };
  if (result?.error_summary)
    return { summary: result.error_summary, detail: result.error_detail };
  return {
    summary: result?.change_summary ?? 'Unsaved changes',
    detail: result?.change_detail,
  };
}

// ---- The cards ----

/** The titles of the cards, and their names on a phone's tabs. */
const sections = [
  { value: 'Individual services', label: 'Individual services' },
  { value: 'Group rates · Player Highlights', label: 'Group rates' },
  { value: 'Team Coverage & add-ons', label: 'Team Coverage & add-ons' },
  { value: 'Deposits', label: 'Deposits' },
  { value: 'Conflict check', label: 'Conflict check' },
] as const;
type Section = (typeof sections)[number]['value'];

const findSection = (title: Section) =>
  document.querySelector(`[data-section="${title}"]`);

/** The top bar and the tabs, which stay on screen, with the space under them. */
const TABS_END = 63 + 46 + 16;

/**
 * Figma 21 v3 – Mobile: a tab for every card. They stay under the top bar, and the card that is
 * being read is the chosen one.
 */
function SectionTabs() {
  const [active, setActive] = useState<Section>(sections[0].value);

  useEffect(() => {
    const onScroll = () => {
      const atEnd =
        window.scrollY > 0 &&
        window.innerHeight + window.scrollY >=
          document.documentElement.scrollHeight - 2;
      const read = sections.filter(({ value }) => {
        const top = findSection(value)?.getBoundingClientRect().top;
        return top !== undefined && top <= TABS_END + 8;
      });
      // The last card is too short to reach the tabs.
      const last = atEnd ? sections.at(-1) : read.at(-1);
      setActive((last ?? sections[0]).value);
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  // The row scrolls sideways: keep the chosen tab in it.
  const [row, setRow] = useState<HTMLDivElement | null>(null);
  useEffect(() => {
    const tab = row?.querySelector<HTMLElement>('[aria-pressed="true"]');
    const list = tab?.parentElement;
    if (tab && list)
      list.scrollLeft =
        tab.offsetLeft - (list.clientWidth - tab.offsetWidth) / 2;
  }, [row, active]);

  return (
    <div
      ref={setRow}
      className="sticky top-[63px] z-10 -mx-3 overflow-hidden rounded-t-2xl bg-white pt-1.5"
    >
      <FilterChips
        label="Go to a section"
        options={[...sections]}
        active={active}
        onChange={(title) => findSection(title)?.scrollIntoView()}
        phoneTabs
      />
    </div>
  );
}

const ageGroups = ['U13', 'U14', 'U15', 'U16', 'U17', 'U18/19'];

/** The left column: what things cost. */
function ServiceCards() {
  return (
    <>
      <PriceTable
        title="Individual services"
        description="Price per player, per match"
        columns={['Service', 'Price', 'Show on website']}
      >
        <ItemRow
          path="individual_services.player_highlights"
          name="Player Highlights"
          about="60–90 sec edit · social-ready"
        />
        <ItemRow
          path="individual_services.raw_footage"
          name="Raw Footage"
          about="Recorded touches and actions"
        />
        <ItemRow
          path="individual_services.highlight_raw"
          name="Highlight + Raw"
          about="Edit + original footage"
        />
        <ItemRow
          path="individual_services.instagram_carousel"
          name="Instagram Carousel (standalone)"
          about="Cover graphic + selected plays · 4:5 · no group rate"
        />
      </PriceTable>

      <PriceTable
        title="Group rates · Player Highlights"
        description="Worked out per match, from the players booked in that match"
        columns={['Players in the same match', 'Price per player', 'Example']}
        phoneColumns={['Players in the same match', 'Price per player']}
      >
        {/* Read only: it is the Player Highlights price (Figma 21 v3c). */}
        <RateRow
          path={PLAYER_HIGHLIGHTS}
          players={1}
          name="1 player"
          about="Synced with Player Highlights"
          readOnly
        />
        <RateRow
          path="group_rates.two_players_cents"
          players={2}
          name="2 players"
        />
        <RateRow
          path="group_rates.three_players_cents"
          players={3}
          name="3 players"
        />
        <RateRow
          path="group_rates.four_plus_players_cents"
          players={4}
          name="4 or more players"
        />
      </PriceTable>

      <PriceTable
        title="Team Coverage & add-ons"
        description="Team items per match · carousel per player, per match"
        columns={['Item', 'Price', 'Show on website']}
      >
        <ItemRow
          path="team_and_add_ons.team_coverage"
          name="Team Coverage"
          about="Scoreboard carousel or team reel · team photos"
          unit="/ match"
        />
        <ItemRow
          path="team_and_add_ons.instagram_publication"
          name="Ballbandars Instagram Publication"
          about="Optional team add-on"
          prefix="+$"
          unit="/ match"
        />
        <ItemRow
          path="team_and_add_ons.instagram_carousel_addon"
          name="Instagram Carousel (add-on)"
          about="Only with Individual Highlight · per player, per match"
          unit="/ player"
        />
        <ItemRow
          path="team_and_add_ons.video_format"
          name="Video format"
          about="9:16, 4:5 or 16:9"
          isIncluded
        />
      </PriceTable>
    </>
  );
}

/** The right column: deposits and the conflict check. */
function RuleCards() {
  return (
    <>
      <Card title="Deposits" description="Asked only after you approve">
        <div className="divide-y divide-line rounded-xl border border-line">
          <RuleRow
            path="deposits.player_services_cents"
            label="Player services deposit"
            name="Player services"
            about="Per player, per match"
          />
          <RuleRow
            path="deposits.team_coverage_cents"
            label="Team Coverage deposit"
            name="Team Coverage"
            about="Per match, any team size"
          />
          <RuleRow
            path="deposits.payment_window_hours"
            label="Payment window"
            name="Payment window"
            about="Unpaid requests expire"
            unit="hours"
          />
        </div>
      </Card>
      <Card
        title="Conflict check"
        description="How long each match keeps a videographer busy"
      >
        <div className="rounded-xl border border-line">
          {ageGroups.map((age) => (
            <RuleRow
              key={age}
              path={`conflict_check.busy_minutes.${age}`}
              label={`${age} busy time`}
              name={age}
              about="Kickoff + this time"
              unit="min"
            />
          ))}
          <RuleRow
            path="conflict_check.travel_minutes"
            label="Travel between fields"
            name="Travel between fields"
            about="Added when the next match is on another field"
            unit="min"
          />
        </div>
      </Card>
    </>
  );
}

function Card({
  title,
  description,
  children,
}: {
  title: string;
  description: string;
  children: ReactNode;
}) {
  return (
    <section
      aria-label={title}
      data-section={title}
      className="rounded-2xl bg-white p-4 max-md:-mx-3 max-md:scroll-mt-[125px] max-md:px-3"
    >
      <h2 className="text-lg leading-6 font-semibold max-md:leading-[22px]">
        {title}
      </h2>
      <p className="mt-0.5 mb-3.5 text-[13px] leading-4 text-muted max-md:mb-4 max-md:leading-[18px]">
        {description}
      </p>
      {children}
    </section>
  );
}

/**
 * On a phone the columns are closer together (Figma 21 v3 – Mobile), and a table without switches
 * has two: the example is under the name.
 */
function PriceTable({
  columns: allColumns,
  phoneColumns = allColumns,
  children,
  ...card
}: {
  title: string;
  description: string;
  columns: string[];
  phoneColumns?: string[];
  children: ReactNode;
}) {
  const columns = usePhone() ? phoneColumns : allColumns;
  return (
    <Card {...card}>
      <div className="overflow-hidden rounded-xl border border-line">
        <table className="w-full table-fixed text-left text-sm leading-[18px]">
          {/* The price and the last column as in Figma; the name takes the rest. */}
          <colgroup>
            <col />
            <col className="w-[163px] max-md:w-36 max-[22.4rem]:w-28" />
            {columns.length > 2 && (
              <col className="w-[153px] max-md:w-[68px]" />
            )}
          </colgroup>
          <thead className="h-10 bg-canvas text-xs leading-[1.32] tracking-[-0.06px] text-body max-md:h-auto max-md:leading-[15px] max-md:tracking-normal">
            <tr>
              {columns.map((column) => (
                <th
                  key={column}
                  className="px-4 font-medium max-md:py-2.5 max-md:pr-3 max-md:pl-0 max-md:first:pl-3 max-md:nth-3:text-center"
                >
                  {column}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>{children}</tbody>
        </table>
      </div>
    </Card>
  );
}

/** The name and the line under it, or what is wrong in red in place of that line. */
function RowName({
  name,
  about,
  hint,
  children,
}: {
  name: string;
  about?: string;
  hint?: { id: string; text: string };
  children?: ReactNode;
}) {
  return (
    <div className="min-w-0 text-sm leading-[18px] font-semibold max-md:leading-5">
      {name}
      {hint ? (
        <span
          id={hint.id}
          className="mt-0.5 block text-xs leading-4 font-medium text-danger max-md:leading-[15px]"
        >
          {hint.text}
        </span>
      ) : (
        about && (
          <span
            className={cn(
              'mt-0.5 block text-xs leading-4 font-normal max-md:leading-[15px]',
              // Darker over an example (Figma 21 v3 – Mobile).
              children ? 'text-body' : 'text-muted',
            )}
          >
            {about}
          </span>
        )
      )}
      {children}
    </div>
  );
}

const Cell = ({ children }: { children: ReactNode }) => (
  <td className="px-4 py-3 max-md:pr-3 max-md:pl-0 max-md:nth-3:text-center">
    {children}
  </td>
);

/** The id of the line that says what is wrong with a field, while something is. */
function useHint(path: string) {
  const id = useId();
  const text = useForm().hintOf(path);
  return text ? { id, text } : undefined;
}

/** A service or an add-on: its price, and whether the website offers it. */
function ItemRow({
  path,
  name,
  about,
  prefix,
  unit,
  isIncluded = false,
}: {
  path: string;
  name: string;
  about: string;
  prefix?: string;
  unit?: string;
  /** It has no price. */
  isIncluded?: boolean;
}) {
  const { valueOf, change } = useForm();
  const price = `${path}.price_cents`;
  const hint = useHint(price);
  const shown = `${path}.show_on_website`;
  return (
    <tr className="h-[59px] border-t border-line">
      <td className="py-3 pr-2 pl-4 max-md:px-3">
        <RowName name={name} about={about} hint={hint} />
      </td>
      <Cell>
        {isIncluded ? (
          <span className="text-[13px] text-muted">Included</span>
        ) : (
          <ValueInput
            path={price}
            label={`${name} price`}
            prefix={prefix}
            unit={unit}
            describedBy={hint?.id}
          />
        )}
      </Cell>
      <Cell>
        <Switch
          label={`Show ${name} on the website`}
          checked={valueOf(shown) === true}
          onChange={(value) => change(shown, value)}
        />
      </Cell>
    </tr>
  );
}

/** A group rate, and what the players pay together. What is wrong takes the example's place. */
function RateRow({
  path,
  players,
  name,
  about,
  readOnly = false,
}: {
  path: string;
  players: number;
  name: string;
  about?: string;
  /** Shows a price that is changed elsewhere. */
  readOnly?: boolean;
}) {
  const phone = usePhone();
  const hint = useHint(path);
  const rate = parseMoney(String(useForm().valueOf(path)));
  const example = hint ? (
    <span
      id={hint.id}
      className="block text-[13px] leading-4 font-medium text-danger max-md:mt-0.5 max-md:leading-[18px] max-md:font-normal"
    >
      {hint.text}
    </span>
  ) : (
    <span className="block text-[13px] leading-4 font-normal text-body max-md:mt-0.5 max-md:leading-[18px]">
      {rate === null
        ? '—'
        : `${players} × ${money(rate)} = ${money(rate * players)}`}
    </span>
  );
  return (
    <tr className="h-[59px] border-t border-line">
      <td className="py-3 pr-2 pl-4 max-md:px-3">
        <RowName name={name} about={about}>
          {phone && example}
        </RowName>
      </td>
      <Cell>
        <ValueInput
          path={path}
          label={`${name} rate`}
          describedBy={readOnly ? undefined : hint?.id}
          readOnly={readOnly}
        />
      </Cell>
      {!phone && <Cell>{example}</Cell>}
    </tr>
  );
}

/** A deposit, the payment window or a time of the conflict check. */
function RuleRow({
  path,
  label,
  unit,
  ...name
}: {
  path: string;
  label: string;
  name: string;
  about: string;
  unit?: string;
}) {
  const hint = useHint(path);
  return (
    <div className="flex items-center justify-between gap-4 px-4 py-3 max-md:gap-3 max-md:px-3">
      <RowName {...name} hint={hint} />
      <ValueInput
        path={path}
        label={label}
        prefix={path.endsWith('_cents') ? '$' : undefined}
        unit={unit}
        describedBy={hint?.id}
        className="w-[130px] max-md:w-[132px] max-[22.4rem]:w-[100px]"
      />
    </div>
  );
}

/**
 * An amount in whole dollars, or a number of hours or minutes. Green once changed (Figma 21a),
 * red when it needs fixing (21c).
 */
function ValueInput({
  path,
  label,
  prefix = path.endsWith('_cents') ? '$' : undefined,
  unit,
  describedBy,
  readOnly = false,
  className = 'w-[140px] max-md:w-[132px] max-[22.4rem]:w-[100px]',
}: {
  path: string;
  label: string;
  /** "$" or "+$" */
  prefix?: string;
  /** "/ match" or "min" */
  unit?: string;
  /** The line that says what is wrong. */
  describedBy?: string;
  /** Grey, and cannot be typed in: the value is changed in another field. */
  readOnly?: boolean;
  className?: string;
}) {
  const { valueOf, isEdited, change } = useForm();
  const isMoney = path.endsWith('_cents');
  return (
    <div
      className={cn(
        'flex h-9 shrink-0 items-center rounded-lg border text-sm leading-[18px] font-semibold focus-within:border-ink',
        readOnly
          ? 'border-line bg-canvas font-medium text-muted max-md:bg-white max-md:font-semibold max-md:text-ink max-md:opacity-50'
          : describedBy
            ? 'border-danger/50 bg-danger-bg max-md:border-danger'
            : isEdited(path)
              ? 'border-green/60 bg-green-bg max-md:border-green'
              : 'border-line bg-white',
        className,
      )}
    >
      {prefix && (
        <span
          aria-hidden
          className="shrink-0 pl-3.5 max-md:pl-3 max-md:font-medium"
        >
          {prefix}
        </span>
      )}
      <input
        aria-label={label}
        aria-invalid={describedBy ? true : undefined}
        aria-describedby={describedBy}
        inputMode={isMoney ? 'decimal' : 'numeric'}
        autoComplete="off"
        readOnly={readOnly}
        maxLength={10}
        value={String(valueOf(path))}
        onChange={({ target }) =>
          change(path, isMoney ? target.value : target.value.replace(/\D/g, ''))
        }
        onBlur={({ target }) => {
          // "$160" or "160.00" reads 160.
          const cents = isMoney ? parseMoney(target.value) : null;
          if (cents !== null && dollars(cents) !== target.value)
            change(path, dollars(cents));
        }}
        className={cn(
          'h-full w-full min-w-0 bg-transparent pr-2 outline-none max-md:pr-1.5',
          prefix ? 'pl-2 max-md:pl-1.5' : 'pl-3.5 max-md:pl-3',
        )}
      />
      {unit && (
        <span
          aria-hidden
          className="shrink-0 pr-3.5 text-xs font-normal whitespace-nowrap text-muted max-md:pr-3 max-md:font-medium"
        >
          {unit}
        </span>
      )}
    </div>
  );
}
