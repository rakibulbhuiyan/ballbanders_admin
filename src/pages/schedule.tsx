import { useState, type ReactNode } from 'react';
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

/** How many matches of a day show before "Show 2 more matches". */
const DAY_ROWS = 3;

/** Figma 18 to 18d. The event is in the address, so Back, reload and links keep it. */
export function SchedulePage() {
  const toast = useToast();
  const [params, setParams] = useSearchParams();
  const eventId = params.get('event') ?? '';
  const overview = useQuery(bookingQueries.scheduleOverview(eventId));
  const { data } = overview;

  const csv = useMutation({
    mutationFn: () => exportSchedule(eventId),
    onSuccess: (name) =>
      toast(
        `${name} downloaded · ${count(data?.match_count ?? 0, 'match', 'matches')}`,
      ),
    onError: (error) => toast(errorMessage(error), 'error'),
  });

  return (
    <div className="flex flex-col gap-4">
      <PageHeading title="Coverage schedule">
        Every requested match, day by day. Plan who films where, and spot
        clashes before you approve.
      </PageHeading>
      <section aria-label="Matches" className="rounded-2xl bg-white">
        <div className="flex min-h-[85px] flex-wrap items-center gap-3 border-b border-line px-4 py-4 md:px-5">
          <div
            className={cn(
              'min-w-60 flex-1 transition-opacity',
              overview.isPlaceholderData && 'opacity-60',
            )}
          >
            <h2 className="text-lg leading-[1.45] font-semibold">
              {data?.title ?? (eventId ? 'Event' : 'Next 7 days')}
            </h2>
            <p className="mt-0.5 min-h-[18px] text-[13px] leading-[1.4] text-body">
              {data && facts(data)}
            </p>
          </div>
          {data && data.match_count > 0 && (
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
          className={cn('flex flex-col p-4 pb-6', eventId ? 'gap-4' : 'gap-6')}
        >
          <FilterChips
            label="Choose a schedule"
            options={tabs(data)}
            active={eventId}
            onChange={(id) => setParams(id ? { event: id } : {})}
          />
          {/* The key closes the opened days when another tab is chosen. */}
          <Days
            key={eventId}
            eventId={eventId}
            hasEvents={(data?.tabs.length ?? 0) > 0}
          />
        </div>
      </section>
    </div>
  );
}

/** "Sat, Oct 24 – Fri, Oct 30 · 16 matches · all events" or "Oct 30–Nov 1 · Richmond, VA" */
function facts({ event, range_label, match_count }: ScheduleOverview) {
  if (event)
    // Without the year, unless the event runs into the next one.
    return `${event.dates_label.replace(/^([^,]*), \d{4}$/, '$1')} · ${event.location}`;
  const matches =
    match_count > 0 ? count(match_count, 'match', 'matches') : 'no matches yet';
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
function Days({ eventId, hasEvents }: { eventId: string; hasEvents: boolean }) {
  const toast = useToast();
  const query = useInfiniteQuery(bookingQueries.scheduleMatches(eventId));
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

  if (matches.length === 0)
    return query.isSuccess ? (
      <Empty isEvent={eventId !== ''} hasEvents={hasEvents} />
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
            {`Showing ${shown.length} of ${query.data?.pages[0]?.count} ${eventId ? '' : 'upcoming '}matches`}
          </p>
          <button
            type="button"
            disabled={isBusy}
            aria-busy={query.isFetchingNextPage || undefined}
            onClick={() =>
              // The next page can be all hidden rows of the last day.
              void loadUntil((rows) => visible(rows).length > shown.length)
            }
            className={compactButtonClass.outline}
          >
            Load more matches
          </button>
        </div>
      )}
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
      className="flex h-[41px] w-full cursor-pointer items-center justify-center gap-1.5 border-t border-line text-[13px] font-medium hover:bg-canvas focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ink disabled:cursor-progress"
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
  hasEvents,
}: {
  isEvent: boolean;
  hasEvents: boolean;
}) {
  return (
    <div className="flex min-h-[238px] flex-col items-center justify-center rounded-xl border border-dashed border-line px-4 py-10 text-center">
      <span className="grid size-10 place-items-center rounded-full bg-canvas">
        <img src={calendarIcon} alt="" width={20} height={20} />
      </span>
      <p className="mt-2.5 text-sm leading-[1.45] font-semibold">
        {isEvent
          ? 'No matches at this event yet'
          : 'No matches in the next 7 days'}
      </p>
      <p className="mt-1.5 text-[13px] leading-4 text-muted">
        New requests show up here as soon as customers book coverage.
        {!isEvent && hasEvents && (
          <>
            <br />
            Pick an event above to see its full schedule.
          </>
        )}
      </p>
    </div>
  );
}
