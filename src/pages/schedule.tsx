import { useId, useState, type ReactNode } from 'react';
import {
  useInfiniteQuery,
  useMutation,
  useQuery,
  type InfiniteData,
} from '@tanstack/react-query';
import { Link, useSearchParams } from 'react-router';
import {
  bookingQueries,
  exportSchedule,
  type ScheduleMatch,
  type ScheduleOverview,
} from '@/api/bookings';
import { errorMessage } from '@/api/errors';
import calendarIcon from '@/assets/admin/icon-calendar.svg';
import chevronIcon from '@/assets/admin/icon-chevron-left.svg';
import { PageHeading } from '@/components/app-shell';
import { BookingMenu } from '@/components/booking-menu';
import { compactButtonClass } from '@/components/button';
import { FilterChips } from '@/components/filter-chips';
import { FlagPill, StatusPill } from '@/components/pill';
import { QueryMessage } from '@/components/query-message';
import { useToast } from '@/components/toast';
import { cn } from '@/lib/cn';
import { count } from '@/lib/format';
import { usePhone } from '@/lib/use-phone';

/** How many matches of a day show before "Show 2 more matches". */
const DAY_ROWS = 3;

/** Figma 18 to 18f. The event and "Confirmed only" are in the address, so Back, reload and links keep them. */
export function SchedulePage() {
  const phone = usePhone();
  const toast = useToast();
  const [params, setParams] = useSearchParams();
  const eventId = params.get('event') ?? '';
  const confirmedOnly = params.get('show') === 'confirmed';
  const show = (id: string, confirmed: boolean) =>
    setParams({
      ...(id && { event: id }),
      ...(confirmed && { show: 'confirmed' }),
    });
  const overview = useQuery(
    bookingQueries.scheduleOverview(eventId, confirmedOnly),
  );
  const { data } = overview;

  const csv = useMutation({
    mutationFn: () => exportSchedule(eventId, confirmedOnly),
    onSuccess: (name) =>
      toast(
        `${name} downloaded · ${count(data?.match_count ?? 0, 'match', 'matches')}`,
      ),
    onError: (error) => toast(errorMessage(error), 'error'),
  });

  // The key closes the opened days when another tab is chosen.
  const days = (
    <Days
      key={`${eventId}-${confirmedOnly}`}
      eventId={eventId}
      confirmedOnly={confirmedOnly}
      hasEvents={(data?.tabs.length ?? 0) > 0}
    />
  );

  return (
    <div className="flex flex-col gap-4">
      <PageHeading title="Coverage schedule" wide large>
        Every requested match, day by day. Plan who films where, and spot
        clashes before you approve.
      </PageHeading>
      <section
        aria-label="Matches"
        className="rounded-2xl bg-white max-md:-mx-3 max-md:overflow-hidden"
      >
        <div className="flex min-h-[85px] items-center gap-3 border-b border-line px-4 py-4 max-md:min-h-0 max-md:border-b-0 max-md:px-3 max-md:pb-3.5 md:flex-wrap md:px-5">
          <div
            className={cn(
              'flex-1 transition-opacity max-md:min-w-0 md:min-w-60',
              overview.isPlaceholderData && 'opacity-60',
            )}
          >
            <h2 className="text-lg leading-[1.45] font-semibold max-md:leading-[25px]">
              {data?.title ?? (eventId ? 'Event' : 'Next 7 days')}
            </h2>
            <p className="mt-0.5 min-h-[18px] text-[13px] leading-[1.4] text-body max-md:max-w-[210px] max-md:leading-[18px]">
              {/* Until the new count is here, it is the one of the other filter. */}
              {data &&
                facts(data, confirmedOnly && !overview.isPlaceholderData)}
            </p>
          </div>
          {/* A phone has it under the tabs (Figma 18 – Mobile). */}
          {!phone && data && (confirmedOnly || data.match_count > 0) && (
            <StatusFilter
              confirmedOnly={confirmedOnly}
              onChange={(confirmed) => show(eventId, confirmed)}
            />
          )}
          {/* A phone has it on the empty screen too (Figma 18d – Mobile). */}
          {data && (phone || data.match_count > 0) && (
            <button
              type="button"
              disabled={csv.isPending}
              aria-busy={csv.isPending || undefined}
              onClick={() => csv.mutate()}
              className={cn(compactButtonClass.outline, 'px-4!')}
            >
              Export CSV
            </button>
          )}
        </div>
        <div
          className={cn(
            'flex flex-col max-md:gap-0 md:p-4 md:pb-6',
            eventId ? 'gap-4' : 'gap-6',
          )}
        >
          <FilterChips
            label="Choose a schedule"
            options={tabs(data)}
            active={eventId}
            onChange={(id) => show(id, confirmedOnly)}
            phoneTabs
          />
          {phone ? (
            <StatusFilter
              confirmedOnly={confirmedOnly}
              onChange={(confirmed) => show(eventId, confirmed)}
            />
          ) : (
            days
          )}
          {/* On a phone the empty screen is in this card, and the days have cards of their own. */}
          {phone && data?.match_count === 0 && (
            <div className="px-3 pt-4 pb-4">
              <Empty
                isEvent={eventId !== ''}
                confirmedOnly={confirmedOnly}
                hasEvents={data.tabs.length > 0}
              />
            </div>
          )}
        </div>
      </section>
      {phone && data?.match_count !== 0 && days}
    </div>
  );
}

/** Figma 18c: "All matches" or "Confirmed only". On a phone: "All Matches" or "Confirmed Only". */
function StatusFilter({
  confirmedOnly,
  onChange,
}: {
  confirmedOnly: boolean;
  onChange: (confirmedOnly: boolean) => void;
}) {
  const phone = usePhone();
  const labels = phone
    ? ['All Matches', 'Confirmed Only']
    : ['All matches', 'Confirmed only'];
  return (
    <fieldset aria-label="Filter matches" className="max-md:p-3">
      <div className="flex w-fit gap-1 rounded-full bg-canvas p-1">
        {[false, true].map((confirmed) => (
          <button
            key={String(confirmed)}
            type="button"
            aria-pressed={confirmed === confirmedOnly}
            onClick={() => onChange(confirmed)}
            className={cn(
              'cursor-pointer rounded-full px-3.5 py-1.5 text-[13px] leading-[18px] font-medium focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink',
              confirmed === confirmedOnly ? 'bg-ink text-white' : 'text-body',
            )}
          >
            {labels[Number(confirmed)]}
          </button>
        ))}
      </div>
    </fieldset>
  );
}

/** "16 matches", "5 confirmed matches" or "no matches yet" */
function countLabel(matchCount: number, confirmedOnly: boolean) {
  const kind = confirmedOnly ? 'confirmed ' : '';
  return matchCount > 0
    ? count(matchCount, `${kind}match`, `${kind}matches`)
    : `no ${kind}matches yet`;
}

/** "Sat, Oct 24 – Fri, Oct 30 · 16 matches · all events" or "Oct 30–Nov 1 · Richmond, VA" */
function facts(
  { event, range_label, match_count }: ScheduleOverview,
  confirmedOnly: boolean,
) {
  if (event)
    // Without the year, unless the event runs into the next one.
    return `${event.dates_label.replace(/^([^,]*), \d{4}$/, '$1')} · ${event.location}`;
  const matches = countLabel(match_count, confirmedOnly);
  return `${range_label} · ${matches} · all events`;
}

/** Upcoming has an empty id. An event that has ended has no tab of its own, so it is added. */
function tabs(data?: ScheduleOverview) {
  const events = (data?.tabs ?? []).map((tab) => ({
    value: tab.event_id,
    label: tab.name,
  }));
  const open = data?.event;
  if (open && !events.some(({ value }) => value === open.id))
    events.push({ value: open.id, label: open.name });
  return [{ value: '', label: 'Upcoming' }, ...events];
}

const allRows = (data?: InfiniteData<{ results: ScheduleMatch[] }>) =>
  data?.pages.flatMap((page) => page.results) ?? [];

/** The matches, one table per day. */
function Days({
  eventId,
  confirmedOnly,
  hasEvents,
}: {
  eventId: string;
  confirmedOnly: boolean;
  hasEvents: boolean;
}) {
  const phone = usePhone();
  const toast = useToast();
  const query = useInfiniteQuery(
    bookingQueries.scheduleMatches(eventId, confirmedOnly),
  );
  const [openDays, setOpenDays] = useState<string[]>([]);

  const visible = (matches: ScheduleMatch[], open = openDays) => {
    const seen: Record<string, number> = {};
    return matches.filter(({ date }) => {
      seen[date] = (seen[date] ?? 0) + 1;
      return seen[date] <= DAY_ROWS || open.includes(date);
    });
  };
  const matches = allRows(query.data);
  const shown = visible(matches);
  const dates = [...new Set(matches.map(({ date }) => date))];
  const isBusy = query.isFetchingNextPage || query.isPlaceholderData;

  async function loadUntil(isEnough: (matches: ScheduleMatch[]) => boolean) {
    for (let more = true; more;) {
      // One after the other: each page says whether there is a next one.
      // oxlint-disable-next-line no-await-in-loop
      const result = await query.fetchNextPage();
      if (result.isFetchNextPageError)
        toast(errorMessage(result.error), 'error');
      more =
        !result.isFetchNextPageError &&
        result.hasNextPage &&
        !isEnough(allRows(result.data));
    }
  }

  function openDay(date: string, total: number) {
    setOpenDays([...openDays, date]);
    // A day can go on past the matches loaded so far.
    const isWhole = (rows: ScheduleMatch[]) =>
      rows.filter((match) => match.date === date).length >= total;
    if (!isWhole(matches)) void loadUntil(isWhole);
  }

  const loadMore = () =>
    // The next page can be all hidden rows of the last day.
    void loadUntil((rows) => visible(rows).length > shown.length);

  if (phone)
    return (
      <PhoneDays
        query={query}
        isBusy={isBusy}
        confirmedOnly={confirmedOnly}
        shownCount={shown.length}
        onLoadMore={loadMore}
      >
        {dates.map((date) => {
          const rows = shown.filter((match) => match.date === date);
          const total = rows[0]!.day_match_count;
          const hidden = total - rows.length;
          return (
            <PhoneDay key={date} label={rows[0]!.day_label} rows={rows}>
              {(hidden > 0 || rows.length > DAY_ROWS) && (
                <DayButton
                  isBusy={isBusy}
                  isOpen={hidden <= 0}
                  onClick={() =>
                    hidden > 0
                      ? openDay(date, total)
                      : setOpenDays(openDays.filter((open) => open !== date))
                  }
                >
                  {hidden > 0
                    ? `Show ${count(hidden, 'more match', 'more matches')}`
                    : 'Show fewer matches'}
                </DayButton>
              )}
            </PhoneDay>
          );
        })}
      </PhoneDays>
    );

  if (matches.length === 0)
    return query.isSuccess ? (
      <Empty
        isEvent={eventId !== ''}
        confirmedOnly={confirmedOnly}
        hasEvents={hasEvents}
      />
    ) : (
      <QueryMessage query={query} empty="" />
    );

  return (
    <div
      aria-busy={query.isPlaceholderData || undefined}
      className={cn(
        'flex flex-col gap-6 transition-opacity',
        query.isPlaceholderData && 'opacity-60',
      )}
    >
      {dates.map((date) => {
        const rows = shown.filter((match) => match.date === date);
        const { day_label, day_match_count } = rows[0]!;
        const hidden = day_match_count - rows.length;
        return (
          <Day key={date} label={day_label} rows={rows}>
            {hidden > 0 ? (
              <DayButton
                isBusy={isBusy}
                isOpen={false}
                onClick={() => openDay(date, day_match_count)}
              >
                {`Show ${count(hidden, 'more match', 'more matches')}`}
              </DayButton>
            ) : (
              rows.length > DAY_ROWS && (
                <DayButton
                  isBusy={isBusy}
                  isOpen
                  onClick={() =>
                    setOpenDays(openDays.filter((open) => open !== date))
                  }
                >
                  Show fewer matches
                </DayButton>
              )
            )}
          </Day>
        );
      })}
      {query.hasNextPage && (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-[13px] leading-[1.4] text-muted">
            {`Showing ${shown.length} of ${query.data?.pages[0]?.count} ${confirmedOnly ? 'confirmed ' : eventId ? '' : 'upcoming '}matches`}
          </p>
          <button
            type="button"
            disabled={isBusy}
            aria-busy={query.isFetchingNextPage || undefined}
            onClick={loadMore}
            className={compactButtonClass.outline}
          >
            Load more matches
          </button>
        </div>
      )}
    </div>
  );
}

const phoneCard = 'rounded-2xl bg-white max-md:-mx-3 max-md:overflow-hidden';

/** A phone's days, each in a card, then "Load more matches" (Figma 18 – Mobile). */
function PhoneDays({
  query,
  isBusy,
  confirmedOnly,
  shownCount,
  onLoadMore,
  children,
}: {
  query: {
    data?: { pages: { count: number }[] };
    isPending: boolean;
    isSuccess: boolean;
    isPlaceholderData: boolean;
    isFetchingNextPage: boolean;
    hasNextPage: boolean;
    error: unknown;
    refetch: () => unknown;
  };
  isBusy: boolean;
  confirmedOnly: boolean;
  shownCount: number;
  onLoadMore: () => void;
  children: ReactNode;
}) {
  if (!query.isSuccess)
    return (
      <div className={phoneCard}>
        <QueryMessage query={query} empty="" />
      </div>
    );
  return (
    <div
      aria-busy={query.isPlaceholderData || undefined}
      className={cn(
        'flex flex-col gap-4 transition-opacity',
        query.isPlaceholderData && 'opacity-60',
      )}
    >
      {children}
      {query.hasNextPage && (
        <div
          className={cn(
            phoneCard,
            'flex flex-col items-center gap-1 px-3 py-4',
          )}
        >
          <button
            type="button"
            disabled={isBusy}
            aria-busy={query.isFetchingNextPage || undefined}
            onClick={onLoadMore}
            className={compactButtonClass.outline}
          >
            Load more matches
          </button>
          <p className="text-[13px] leading-[18px] text-muted">
            {confirmedOnly
              ? `Showing ${count(shownCount, 'confirmed match', 'confirmed matches')}`
              : `Showing ${shownCount} of ${query.data?.pages[0]?.count} upcoming matches`}
          </p>
        </div>
      )}
    </div>
  );
}

function PhoneDay({
  label,
  rows,
  children,
}: {
  label: string;
  rows: ScheduleMatch[];
  children: ReactNode;
}) {
  return (
    <section aria-label={label} className={phoneCard}>
      <h3 className="px-3 py-4 text-lg leading-[22px] font-semibold tracking-[-0.09px]">
        {label}
      </h3>
      <ul>
        {rows.map((match) => (
          <PhoneMatch key={match.id} match={match} />
        ))}
      </ul>
      {children}
    </section>
  );
}

/** A match on a phone. It opens to show the rest, and its ⋯ button (Figma 18e – Mobile). */
function PhoneMatch({ match }: { match: ScheduleMatch }) {
  const [open, setOpen] = useState(false);
  const detailsId = useId();
  const { booking_request: booking, overlaps } = match;
  const overlapColor = (kind: string) =>
    kind === 'conflict' ? 'text-danger' : 'text-[#2563eb]';

  return (
    <li className="border-t border-line px-3 py-4">
      <div className="relative flex items-start gap-3">
        <div className="w-[68px] shrink-0">
          <p className="text-sm leading-5 font-semibold whitespace-nowrap">
            {match.time_label}
          </p>
          <p className="mt-0.5 text-xs leading-4 text-muted">{match.field}</p>
        </div>
        <div className="flex min-w-0 flex-1 flex-col items-start gap-0.5">
          <div className="flex max-w-full items-center gap-1.5">
            <p className="truncate text-sm leading-5 font-semibold">
              {match.team_name}
            </p>
            {match.age_group && (
              <span className="shrink-0 rounded-sm bg-ink/6 px-1.5 py-0.5 text-[11px] leading-[13px] font-semibold text-body">
                {match.age_group}
              </span>
            )}
          </div>
          <p className="text-xs leading-4 text-muted">
            {[match.opponent && `vs ${match.opponent}`, match.service_label]
              .filter(Boolean)
              .join(' · ')}
          </p>
          <StatusPill status={match.status} />
          {overlaps.map((overlap) => (
            <p
              key={overlap.match_id}
              className={cn('text-xs leading-4', overlapColor(overlap.kind))}
            >
              {overlap.label}
            </p>
          ))}
        </div>
        {/* The button covers the whole line; the ⋯ button sits above it. */}
        <button
          type="button"
          aria-label={`Details of ${match.team_name}, ${match.time_label}`}
          aria-expanded={open}
          aria-controls={detailsId}
          onClick={() => setOpen(!open)}
          className="shrink-0 cursor-pointer outline-none after:absolute after:-inset-x-3 after:-inset-y-4 focus-visible:after:outline-2 focus-visible:after:-outline-offset-2 focus-visible:after:outline-ink"
        >
          <img
            src={chevronIcon}
            alt=""
            width={16}
            height={16}
            className={open ? 'rotate-90' : '-rotate-90'}
          />
        </button>
        {open && (
          <BookingMenu booking={{ ...booking, actions: match.actions }} />
        )}
      </div>
      {open && (
        <dl
          id={detailsId}
          className="mt-3 flex flex-col gap-2 rounded-lg bg-canvas p-3 text-[13px] leading-[18px]"
        >
          <Detail label="Event">{match.event.name}</Detail>
          <Detail label="Request">
            <Link
              to={`/booking-requests/${booking.id}`}
              className="rounded-xs focus-visible:outline-2 focus-visible:outline-ink"
            >
              {booking.request_number}
            </Link>
          </Detail>
          <Detail label="Customer">{booking.customer_name}</Detail>
          <Detail label="Details">{match.service_detail}</Detail>
          <Detail label="Overlap">
            {overlaps.length === 0
              ? '—'
              : overlaps.map((overlap) => (
                  <span
                    key={overlap.match_id}
                    className={cn('block', overlapColor(overlap.kind))}
                  >
                    {[overlap.label, overlap.detail]
                      .filter(Boolean)
                      .join(' · ')}
                  </span>
                ))}
          </Detail>
          {match.note && (
            <div>
              <dt className="text-body">Customer note</dt>
              <dd className="mt-0.5 font-medium wrap-anywhere">{match.note}</dd>
            </div>
          )}
        </dl>
      )}
    </li>
  );
}

function Detail({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex justify-between gap-3">
      <dt className="shrink-0 text-body">{label}</dt>
      <dd className="min-w-0 text-right font-medium wrap-anywhere">
        {children}
      </dd>
    </div>
  );
}

// Figma's column widths. The first one includes the table's 16px padding.
const columns = [
  { label: 'Time', width: 134 },
  { label: 'Match', width: 319 },
  { label: 'Request', width: 138 },
  { label: 'Service', width: 173 },
  { label: 'Status', width: 128 },
  { label: 'Overlap', width: 140 },
];

function Day({
  label,
  rows,
  children,
}: {
  label: string;
  rows: ScheduleMatch[];
  /** The last row: "Show 2 more matches". */
  children: ReactNode;
}) {
  return (
    <section aria-label={label}>
      <h3 className="mb-3 text-base leading-5 font-semibold">{label}</h3>
      <div className="overflow-x-auto rounded-xl border border-line">
        <table className="table-cards w-full table-fixed text-left md:min-w-[1106px]">
          <colgroup>
            {columns.map((column) => (
              <col key={column.label} style={{ width: column.width }} />
            ))}
            <col />
          </colgroup>
          <thead className="h-10 bg-canvas text-xs leading-[1.32] tracking-[-0.06px] text-body">
            <tr>
              {columns.map((column) => (
                <th key={column.label} className="font-medium first:pl-4">
                  {column.label}
                </th>
              ))}
              <th className="pr-4 text-right font-medium">Action</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((match) => (
              <Row key={match.id} match={match} />
            ))}
          </tbody>
        </table>
        {children}
      </div>
    </section>
  );
}

function DayButton({
  isBusy,
  isOpen,
  onClick,
  children,
}: {
  isBusy: boolean;
  isOpen: boolean;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      aria-expanded={isOpen}
      disabled={isBusy}
      onClick={onClick}
      className="flex h-[41px] w-full cursor-pointer items-center justify-center gap-1.5 border-t border-line text-[13px] font-medium hover:bg-canvas focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ink disabled:cursor-progress max-md:h-[43px]"
    >
      {children}
      <img
        src={chevronIcon}
        alt=""
        width={16}
        height={16}
        className={isOpen ? 'rotate-90' : '-rotate-90'}
      />
    </button>
  );
}

function Row({ match }: { match: ScheduleMatch }) {
  const { booking_request: booking, overlaps } = match;
  // Figma: the small lines are grey in a row with an overlap.
  const subClass = overlaps.length > 0 ? 'text-muted' : 'text-body';
  return (
    <tr className="relative h-[70px] border-t border-line [--card-columns:1fr_1fr] hover:bg-canvas">
      <td className="py-4 pr-2 pl-4">
        <Main>{match.time_label}</Main>
        <Sub className="text-muted">{match.field}</Sub>
      </td>
      <td className="py-4 pr-6 max-md:col-span-2">
        <div className="flex items-center gap-1.5">
          <Main>{match.team_name}</Main>
          {match.age_group && (
            <span className="shrink-0 rounded-md bg-ink/6 px-1.5 text-[11px] leading-[18px] font-medium text-body">
              {match.age_group}
            </span>
          )}
        </div>
        <Sub className="text-muted">
          {[match.opponent && `vs ${match.opponent}`, match.event.name]
            .filter(Boolean)
            .join(' · ')}
        </Sub>
        {match.note && (
          <Sub className="text-body">
            <strong className="font-semibold text-ink">Note:</strong>{' '}
            {match.note}
          </Sub>
        )}
      </td>
      <td className="py-4 pr-2">
        {/* The link covers the whole row; the ⋯ button sits above it. */}
        <Link
          to={`/booking-requests/${booking.id}`}
          className="block text-sm leading-[19px] font-semibold after:absolute after:inset-0 focus-visible:outline-none focus-visible:after:outline-2 focus-visible:after:-outline-offset-2 focus-visible:after:outline-ink"
        >
          {booking.request_number}
        </Link>
        <Sub className={cn('truncate', subClass)}>{booking.customer_name}</Sub>
      </td>
      <td className="py-4 pr-5">
        <p className="text-[13px] leading-[18px] font-semibold">
          {match.service_label}
        </p>
        <Sub className={subClass}>{match.service_detail}</Sub>
      </td>
      <td className="py-4 pr-2 max-md:col-span-2">
        <StatusPill status={match.status} />
      </td>
      <td
        className={cn(
          'py-4 pr-2 max-md:col-span-2',
          overlaps.length === 0 && 'max-md:hidden!',
        )}
      >
        {overlaps.length === 0 ? (
          <span className="text-sm text-muted">—</span>
        ) : (
          <ul className="flex flex-col gap-2">
            {overlaps.map((overlap) => (
              <li key={overlap.match_id}>
                <FlagPill flag={overlap} />
                {overlap.detail && (
                  <Sub className="mt-1 text-body">{overlap.detail}</Sub>
                )}
              </li>
            ))}
          </ul>
        )}
      </td>
      <td className="py-4 pr-4 max-md:col-start-2 max-md:row-start-1">
        <div className="flex justify-end">
          <BookingMenu booking={{ ...booking, actions: match.actions }} />
        </div>
      </td>
    </tr>
  );
}

function Main({ children }: { children: ReactNode }) {
  return (
    <p className="truncate text-sm leading-[19px] font-semibold">{children}</p>
  );
}

function Sub({
  className,
  children,
}: {
  className: string;
  children: ReactNode;
}) {
  return <p className={cn('text-xs leading-[15px]', className)}>{children}</p>;
}

/** Figma 18d. */
function Empty({
  isEvent,
  confirmedOnly,
  hasEvents,
}: {
  isEvent: boolean;
  confirmedOnly: boolean;
  hasEvents: boolean;
}) {
  return (
    <div className="flex min-h-[238px] flex-col items-center justify-center rounded-xl border border-dashed border-line px-4 py-10 text-center max-md:min-h-[262px]">
      <span className="grid size-10 place-items-center rounded-full bg-canvas max-md:size-[42px]">
        <img src={calendarIcon} alt="" width={20} height={20} />
      </span>
      <p className="mt-2.5 text-sm leading-[1.45] font-semibold max-md:mt-2 max-md:leading-5">
        {`No ${confirmedOnly ? 'confirmed ' : ''}matches ${isEvent ? 'at this event yet' : 'in the next 7 days'}`}
      </p>
      <p className="mt-1.5 text-[13px] leading-4 text-muted max-md:mt-2 max-md:leading-[18px]">
        {confirmedOnly
          ? 'Bookings show up here as soon as their deposit is paid.'
          : 'New requests show up here as soon as customers book coverage.'}
        {!isEvent && hasEvents && (
          <>
            {/* One paragraph on a phone, hence the space. */}{' '}
            <br className="max-md:hidden" />
            Pick an event above to see its full schedule.
          </>
        )}
      </p>
    </div>
  );
}
