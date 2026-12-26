import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useSearchParams } from 'react-router';
import { bookingsKey } from '@/api/bookings';
import { errorMessage } from '@/api/errors';
import {
  closeBookings,
  eventQueries,
  eventsKey,
  openBookings,
  type EventAction,
  type EventRow,
} from '@/api/events';
import closeIcon from '@/assets/auth/icon-close.svg';
import {
  PhoneCell,
  PhoneRow,
  PhoneSub,
  PhoneTable,
} from '@/components/booking-table';
import { ActionMenu, type MenuItem } from '@/components/action-menu';
import { PageHeading } from '@/components/app-shell';
import { compactButtonClass } from '@/components/button';
import { Dialog } from '@/components/dialog';
import { EventDrawer } from '@/components/event-drawer';
import { Pagination } from '@/components/pagination';
import { Pill } from '@/components/pill';
import { QueryMessage } from '@/components/query-message';
import { useToast } from '@/components/toast';
import { cn } from '@/lib/cn';
import { count } from '@/lib/format';
import { usePhone } from '@/lib/use-phone';

const PAGE_SIZE = 10;

/**
 * Figma 19 to 19f. The search pop-up links here with the name of an event, so the search and the
 * page are in the address.
 */
export function EventsPage() {
  const phone = usePhone();
  const [params, setParams] = useSearchParams();
  const search = params.get('search')?.trim() ?? '';
  const page = Math.max(1, Math.floor(Number(params.get('page'))) || 1);
  const list = useQuery(
    eventQueries.list({ search, page, pageSize: PAGE_SIZE }),
  );
  const rows = list.data?.results ?? [];
  const total = list.data?.count ?? 0;
  /** The open drawer: a new event, or the one to edit. */
  const [drawer, setDrawer] = useState<{ event?: EventRow } | null>(null);

  const addButton = (
    <button
      type="button"
      onClick={() => setDrawer({})}
      className={compactButtonClass.primary}
    >
      Add event
    </button>
  );
  const message = rows.length === 0 && (
    <QueryMessage
      query={list}
      empty={search ? 'No events found.' : 'No events yet.'}
    />
  );

  return (
    <div className="flex flex-col gap-4 max-md:gap-6">
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-3">
        <PageHeading title="Events" wide>
          Choose which events customers can request coverage for.
        </PageHeading>
        {!phone && addButton}
      </div>
      <section
        aria-label="All events"
        className="rounded-2xl bg-white max-md:-mx-3 max-md:overflow-hidden"
      >
        <div className="flex min-h-[60px] flex-wrap items-center gap-3 border-b border-line px-4 py-2 max-md:p-3">
          <h2 className="min-w-0 flex-1 text-lg leading-[1.45] font-semibold wrap-anywhere">
            {search ? `Results for “${search}”` : 'All events'}
          </h2>
          {search && (
            <button
              type="button"
              onClick={() => setParams({})}
              className="flex h-9 shrink-0 cursor-pointer items-center gap-1.5 rounded-full bg-canvas pr-3 pl-4 text-sm font-medium hover:brightness-95 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink"
            >
              Clear search
              <img src={closeIcon} alt="" width={16} height={16} />
            </button>
          )}
          {/* On a phone it is in the card (Figma 19 – Mobile). */}
          {phone && addButton}
        </div>
        <div className="flex flex-col gap-4 p-4 pb-6 max-md:p-0">
          {phone ? (
            <div>
              <PhoneTable
                aria-busy={list.isPlaceholderData || undefined}
                className={cn(
                  'transition-opacity',
                  list.isPlaceholderData && 'opacity-60',
                )}
                columns={[
                  { label: 'Event' },
                  { label: 'Booking status', width: 143 },
                ]}
              >
                {rows.map((event) => (
                  <PhoneEventRow
                    key={event.id}
                    event={event}
                    onEdit={() => setDrawer({ event })}
                  />
                ))}
              </PhoneTable>
              {message}
            </div>
          ) : (
            <div className="overflow-x-auto rounded-xl border border-line">
              <table
                aria-busy={list.isPlaceholderData || undefined}
                className={cn(
                  'table-cards w-full table-fixed text-left text-sm leading-[1.45] text-body transition-opacity md:min-w-[1106px]',
                  list.isPlaceholderData && 'opacity-60',
                )}
              >
                <colgroup>
                  {columns.map((column) => (
                    <col key={column.label} style={{ width: column.width }} />
                  ))}
                  <col />
                </colgroup>
                <thead className="h-10 bg-canvas text-xs leading-[1.32] tracking-[-0.06px]">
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
                  {rows.map((event) => (
                    <Row
                      key={event.id}
                      event={event}
                      onEdit={() => setDrawer({ event })}
                    />
                  ))}
                </tbody>
              </table>
              {message}
            </div>
          )}
          {total > PAGE_SIZE && (
            <Pagination
              page={page}
              pageSize={PAGE_SIZE}
              total={total}
              noun="event"
              className="max-md:border-t max-md:border-line max-md:px-3 max-md:pt-6 max-md:pb-6"
              onChange={(next) =>
                setParams({
                  ...(search && { search }),
                  ...(next > 1 && { page: String(next) }),
                })
              }
            />
          )}
        </div>
      </section>
      {drawer && <EventDrawer {...drawer} onClose={() => setDrawer(null)} />}
    </div>
  );
}

// Figma's column widths. The first one includes the table's 16px padding.
const columns = [
  { label: 'Event', width: 312 },
  { label: 'League', width: 138 },
  { label: 'Dates', width: 178 },
  { label: 'Location', width: 178 },
  { label: 'Requests', width: 98 },
  { label: 'Booking status', width: 130 },
];

const statusTones = {
  accepting: 'green',
  coming_soon: 'yellow',
  closed: 'muted',
} as const;

function Row({ event, onEdit }: { event: EventRow; onEdit: () => void }) {
  return (
    // The row of the open menu is grey (Figma 19a).
    <tr className="h-[60px] border-t border-line has-aria-expanded:bg-canvas">
      <td className="truncate pr-2 pl-4 font-semibold text-ink">
        {event.name}
      </td>
      <td data-label="League" className="truncate pr-2">
        {event.league.name}
      </td>
      <td data-label="Dates" className="truncate pr-2">
        {event.dates_label}
      </td>
      <td data-label="Location" className="truncate pr-2">
        {event.location}
      </td>
      <td data-label="Requests" className="pr-2">
        {event.request_count}
      </td>
      <td data-label="Booking status" className="pr-2">
        <Pill tone={statusTones[event.booking_status]}>
          {event.booking_status_label}
        </Pill>
      </td>
      <td className="pr-4 max-md:col-start-2 max-md:row-start-1">
        <div className="flex justify-end">
          <EventMenu event={event} onEdit={onEdit} />
        </div>
      </td>
    </tr>
  );
}

/** A phone's row: the event with its facts under it, and its status with the ⋯ button. */
function PhoneEventRow({
  event,
  onEdit,
}: {
  event: EventRow;
  onEdit: () => void;
}) {
  return (
    <PhoneRow>
      <PhoneCell>
        <div className="flex flex-col gap-0.5">
          <p className="text-sm leading-5 font-semibold wrap-anywhere">
            {event.name}
          </p>
          <PhoneSub>{`${event.league.name} · ${event.dates_label}`}</PhoneSub>
          <PhoneSub>
            {`${event.location} · ${count(event.request_count, 'request')}`}
          </PhoneSub>
        </div>
      </PhoneCell>
      <PhoneCell>
        <div className="flex items-center justify-between gap-1">
          <Pill tone={statusTones[event.booking_status]}>
            {event.booking_status_label}
          </Pill>
          <EventMenu event={event} onEdit={onEdit} />
        </div>
      </PhoneCell>
    </PhoneRow>
  );
}

/** The ⋯ menu (Figma 19a and 19e), the pop-up of Close bookings (19d) and its toast (19f). */
function EventMenu({ event, onEdit }: { event: EventRow; onEdit: () => void }) {
  const toast = useToast();
  const queryClient = useQueryClient();
  const [closing, setClosing] = useState(false);
  const change = useMutation({
    mutationFn: (send: typeof closeBookings) => send(event.id),
    onSuccess: ({ message }) => toast(message),
    onError: (error) => toast(errorMessage(error), 'error'),
    // After an error too: on a 409 someone else has changed the event.
    onSettled: () => {
      setClosing(false);
      void queryClient.invalidateQueries({ queryKey: eventsKey });
      void queryClient.invalidateQueries({ queryKey: bookingsKey });
    },
  });

  const items: Record<EventAction, MenuItem> = {
    edit: { label: 'Edit event', onSelect: onEdit },
    view_coverage_schedule: {
      label: 'View coverage schedule',
      to: `/schedule?${new URLSearchParams({ event: event.id })}`,
    },
    open_bookings: {
      label:
        event.booking_status === 'closed' ? 'Reopen bookings' : 'Open bookings',
      onSelect: () => change.mutate(openBookings),
    },
    close_bookings: {
      label: 'Close bookings',
      danger: true,
      onSelect: () => setClosing(true),
    },
  };
  // One line, above the actions that change the status.
  const firstChange = event.actions.find((action) =>
    ['open_bookings', 'close_bookings'].includes(action),
  );

  const requests = event.request_count;
  return (
    <>
      <ActionMenu
        label={`Actions for ${event.name}`}
        disabled={change.isPending}
        items={event.actions.map((action) => ({
          ...items[action],
          divided: action === firstChange,
        }))}
      />
      {closing && (
        <Dialog
          title={`Close bookings for ${event.name}?`}
          description={[
            'Customers won’t be able to request coverage for this event.',
            requests > 0 &&
              `The ${count(requests, 'existing request')} ${requests === 1 ? 'isn’t' : 'aren’t'} affected.`,
          ]
            .filter(Boolean)
            .join(' ')}
          confirmLabel="Close bookings"
          tone="danger"
          loading={change.isPending}
          onConfirm={() => change.mutate(closeBookings)}
          onClose={() => setClosing(false)}
        />
      )}
    </>
  );
}
