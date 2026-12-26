import {
  useEffect,
  useId,
  useRef,
  useState,
  type KeyboardEvent,
  type ReactNode,
} from 'react';
import { createPortal } from 'react-dom';
import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router';
import { bookingQueries, type SearchResults } from '@/api/bookings';
import arrowIcon from '@/assets/admin/icon-arrow-right.svg';
import calendarIcon from '@/assets/admin/icon-calendar.svg';
import inboxIcon from '@/assets/admin/icon-inbox.svg';
import searchIcon from '@/assets/admin/icon-search-dark.svg';
import closeIcon from '@/assets/auth/icon-close.svg';
import { StatusPill } from '@/components/pill';
import { QueryMessage } from '@/components/query-message';
import { count } from '@/lib/format';
import { useSettled } from '@/lib/use-settled';

export const SEARCH_PLACEHOLDER = 'ID, name, email or event';

/**
 * Figma 25 results, 25a no results, 25b many results. It searches while the admin types.
 * The arrow keys move the grey row and Enter opens it. On a phone it covers the top of the screen,
 * with each status under its request (25 – Mobile). Render it only while it is open.
 */
export function SearchDialog({
  initialText,
  onClose,
}: {
  initialText: string;
  onClose: () => void;
}) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const listId = useId();
  const [text, setText] = useState(initialText);
  const typed = text.trim();
  const q = useSettled(typed, 200);
  const search = useQuery(bookingQueries.search(q));
  // While the next text loads, the results of the last one stay.
  const results = typed && q ? search.data : undefined;
  const isCurrent = typed === q && !search.isPlaceholderData;

  // The grey row: the first one, until the admin moves it. New results start at the top again.
  const [moved, setMoved] = useState({ q: '', index: 0 });
  const active = moved.q === results?.q ? moved.index : 0;
  const setActive = (index: number) =>
    results && setMoved({ q: results.q, index });
  const optionId = (index: number) => `${listId}-${index}`;

  useEffect(() => {
    if (!dialogRef.current?.open) dialogRef.current?.showModal();
    inputRef.current?.select();
  }, []);

  function onKeyDown(event: KeyboardEvent) {
    const options = results ? optionCount(results) : 0;
    if (options === 0 || event.nativeEvent.isComposing) return;
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      const step = event.key === 'ArrowDown' ? 1 : -1;
      const next = (active + step + options) % options;
      setActive(next);
      document
        .getElementById(optionId(next))
        ?.scrollIntoView({ block: 'nearest' });
    } else if (event.key === 'Enter' && isCurrent) {
      document.getElementById(optionId(active))?.click();
    }
  }

  return createPortal(
    // The mouse is only for closing by a click outside; Escape does it for the keyboard.
    // oxlint-disable-next-line jsx-a11y/no-noninteractive-element-interactions
    <dialog
      ref={dialogRef}
      aria-label="Search"
      onClose={onClose}
      onMouseDown={(event) => {
        // Outside the pop-up.
        if (event.target === event.currentTarget) onClose();
      }}
      className="mx-auto mt-[min(120px,12dvh)] mb-0 w-[640px] max-w-[calc(100vw-32px)] overflow-hidden rounded-2xl bg-white text-ink shadow-[0_16px_32px_#12120e1f] outline-none backdrop:bg-ink/45 open:flex open:flex-col max-md:mt-0 max-md:w-full max-md:max-w-none max-md:rounded-t-none max-md:shadow-[0_16px_40px_#12120e1f]"
    >
      <div className="flex h-[65px] shrink-0 items-center gap-3 border-b border-line px-5 max-md:pr-3 max-md:pl-4">
        <img src={searchIcon} alt="" width={20} height={20} />
        <input
          ref={inputRef}
          role="combobox"
          aria-label="Search"
          aria-expanded={!!results && optionCount(results) > 0}
          aria-controls={listId}
          aria-activedescendant={results && optionId(active)}
          aria-autocomplete="list"
          autoComplete="off"
          spellCheck={false}
          enterKeyHint="search"
          maxLength={100}
          placeholder={SEARCH_PLACEHOLDER}
          value={text}
          onChange={(event) => setText(event.target.value)}
          onKeyDown={onKeyDown}
          className="h-full min-w-0 flex-1 font-medium outline-none placeholder:font-normal placeholder:text-muted"
        />
        <button
          type="button"
          aria-label="Close"
          onClick={onClose}
          className="grid size-8 shrink-0 cursor-pointer place-items-center rounded-full bg-canvas hover:brightness-95 focus-visible:outline-2 focus-visible:outline-ink"
        >
          <img src={closeIcon} alt="" width={16} height={16} />
        </button>
      </div>
      {results ? (
        optionCount(results) > 0 ? (
          <Results
            listId={listId}
            results={results}
            active={active}
            onActive={setActive}
            optionId={optionId}
            onOpen={onClose}
          />
        ) : (
          <NoResults q={results.q} />
        )
      ) : (
        typed && q && <QueryMessage query={search} empty="" />
      )}
    </dialog>,
    document.body,
  );
}

const hasMore = ({ requests }: SearchResults) =>
  requests.count > requests.results.length;

/** The rows, and "View all" when there are more requests. */
const optionCount = (results: SearchResults) =>
  results.requests.results.length +
  (hasMore(results) ? 1 : 0) +
  results.events.results.length;

function Results({
  listId,
  results,
  active,
  onActive,
  optionId,
  onOpen,
}: {
  listId: string;
  results: SearchResults;
  active: number;
  onActive: (index: number) => void;
  optionId: (index: number) => string;
  onOpen: () => void;
}) {
  const requests = results.requests.results;
  const events = results.events.results;
  const firstEvent = requests.length + (hasMore(results) ? 1 : 0);
  // The focus stays in the input, which names the chosen row for screen readers.
  const option = (index: number, to: string) => ({
    id: optionId(index),
    role: 'option',
    tabIndex: -1,
    'aria-selected': index === active,
    to,
    onPointerMove: () => index !== active && onActive(index),
    onClick: onOpen,
  });

  return (
    <div
      id={listId}
      // oxlint-disable-next-line jsx-a11y/prefer-tag-over-role
      role="listbox"
      aria-label="Results"
      className="slim-scrollbar max-h-[min(423px,calc(88dvh-100px))] overflow-y-auto px-2 pt-2 pb-3 max-md:max-h-[min(620px,calc(100dvh-145px))]"
    >
      {requests.length > 0 && (
        <Group title="Requests">
          {requests.map((request, index) => (
            <Link
              key={request.id}
              {...option(index, `/booking-requests/${request.id}`)}
              className={rowClass}
            >
              <RowText
                icon={inboxIcon}
                title={`${request.request_number} · ${request.customer_name}`}
              >
                {[
                  request.event_name,
                  request.service_label,
                  request.players_matches_label,
                ].join(' · ')}
              </RowText>
              <span className="flex shrink-0 max-md:col-start-2 max-md:mt-4">
                <StatusPill status={request.status} />
              </span>
            </Link>
          ))}
          {hasMore(results) && (
            <Link
              {...option(
                requests.length,
                `/booking-requests?${new URLSearchParams({ search: results.q })}`,
              )}
              className="group flex scroll-my-10 px-3 py-2 outline-none max-md:px-2 max-md:pt-1.5 max-md:pb-2.5"
            >
              <span className="flex items-center gap-1 rounded-xs border-b border-ink text-[13px] leading-[18px] font-semibold group-aria-selected:bg-canvas">
                {`View all ${count(results.requests.count, 'request')}`}
                <img src={arrowIcon} alt="" width={10} height={8} />
              </span>
            </Link>
          )}
        </Group>
      )}
      {events.length > 0 && (
        <Group title="Events">
          {events.map((event, index) => (
            <Link
              key={event.id}
              {...option(
                firstEvent + index,
                `/events?${new URLSearchParams({ search: event.name })}`,
              )}
              className={rowClass}
            >
              <RowText icon={calendarIcon} title={event.name}>
                {[event.league_name, event.dates_label, event.location].join(
                  ' · ',
                )}
              </RowText>
              <span className="shrink-0 text-[13px] text-muted max-md:col-start-2 max-md:mt-0.5 max-md:leading-[18px]">
                {count(event.request_count, 'request')}
              </span>
            </Link>
          ))}
        </Group>
      )}
    </div>
  );
}

const rowClass =
  'group flex scroll-my-10 items-center gap-3 rounded-[10px] px-3 py-2.5 outline-none aria-selected:bg-canvas max-md:grid max-md:grid-cols-[36px_minmax(0,1fr)] max-md:items-start max-md:gap-y-0 max-md:p-3';

function Group({ title, children }: { title: string; children: ReactNode }) {
  const titleId = useId();
  return (
    // oxlint-disable-next-line jsx-a11y/prefer-tag-over-role
    <div role="group" aria-labelledby={titleId}>
      <p
        id={titleId}
        className="px-3 pt-2 pb-1.5 text-xs leading-[15px] font-medium text-body uppercase max-md:px-2 max-md:pb-3 max-md:leading-[17px]"
      >
        {title}
      </p>
      {children}
    </div>
  );
}

function RowText({
  icon,
  title,
  children,
}: {
  icon: string;
  title: string;
  children: ReactNode;
}) {
  return (
    <>
      <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-canvas group-aria-selected:bg-white">
        <img src={icon} alt="" width={20} height={20} />
      </span>
      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span className="text-sm leading-[1.45] font-semibold max-md:leading-5">
          {title}
        </span>
        <span className="text-[13px] leading-[1.35] text-muted max-md:leading-[18px]">
          {children}
        </span>
      </span>
    </>
  );
}

function NoResults({ q }: { q: string }) {
  return (
    <output className="flex flex-col items-center px-5 pt-12 pb-[50px] max-md:px-6 max-md:pb-[52px]">
      <span className="grid size-11 place-items-center rounded-full bg-canvas">
        <img src={searchIcon} alt="" width={20} height={20} />
      </span>
      <p className="mt-3 max-w-full text-center leading-[1.45] font-semibold wrap-anywhere max-md:w-full max-md:text-left max-md:leading-[1.4]">
        {`No results for “${q}”`}
      </p>
      <p className="mt-1 text-center text-sm leading-[1.45] text-muted max-md:w-full max-md:text-left max-md:leading-5">
        Try a request ID, customer name, email or event.
      </p>
    </output>
  );
}
