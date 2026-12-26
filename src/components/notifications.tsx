import { useEffect, useId, useRef, useState } from 'react';
import {
  useInfiniteQuery,
  useMutation,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query';
import { Link, useLocation } from 'react-router';
import { bookingsKey } from '@/api/bookings';
import { signOut } from '@/api/client';
import {
  addNotice,
  changeNotices,
  markAllRead,
  markRead,
  noticesOf,
  notificationQueries,
  reloadNotices,
  setUnread,
  streamTicket,
  type Notice,
  type NoticeKind,
  type Unread,
} from '@/api/notifications';
import alertIcon from '@/assets/admin/notice-alert.svg';
import bellIcon from '@/assets/admin/icon-bell.svg';
import checkIcon from '@/assets/admin/notice-check.svg';
import clockIcon from '@/assets/admin/notice-clock.svg';
import inboxIcon from '@/assets/admin/notice-inbox.svg';
import { QueryMessage } from '@/components/query-message';
import { cn } from '@/lib/cn';
import { noticeTime } from '@/lib/format';

const looks: Record<NoticeKind, { icon: string; tone: string }> = {
  new_request: { icon: inboxIcon, tone: 'bg-yellow-bg' },
  deposit_link_expiring: { icon: clockIcon, tone: 'bg-yellow-bg' },
  deposit_link_expired: { icon: clockIcon, tone: 'bg-yellow-bg' },
  conflict: { icon: alertIcon, tone: 'bg-danger-bg' },
  // Not in Figma: the API says warning.
  payment_to_refund: { icon: alertIcon, tone: 'bg-danger-bg' },
  deposit_paid: { icon: checkIcon, tone: 'bg-green-bg' },
  balance_paid: { icon: checkIcon, tone: 'bg-green-bg' },
};

/** The bell in the top bar and its panel (Figma 24, 24a). It also keeps the bell up to date. */
export function NotificationBell() {
  useNotificationStream();
  const queryClient = useQueryClient();
  const unread = useQuery(notificationQueries.unread());
  const hasUnread = (unread.data?.unread_count ?? 0) > 0;

  // Open on one screen only: going to another one closes it.
  const { key } = useLocation();
  const [openKey, setOpenKey] = useState<string | null>(null);
  const open = openKey === key;
  const close = () => setOpenKey(null);

  const wrapRef = useRef<HTMLDivElement>(null);
  const bellRef = useRef<HTMLButtonElement>(null);
  const panelId = useId();

  useEffect(() => {
    if (!open) return;
    const onPointerDown = ({ target }: PointerEvent) => {
      if (!wrapRef.current?.contains(target as Node)) setOpenKey(null);
    };
    document.addEventListener('pointerdown', onPointerDown);
    return () => document.removeEventListener('pointerdown', onPointerDown);
  }, [open]);

  // Here, not in the panel: they finish after it closes.
  const read = useMutation({
    mutationFn: markRead,
    onMutate: (id) =>
      changeNotices(queryClient, (notice) =>
        notice.id === id ? { ...notice, is_read: true } : notice,
      ),
    onSuccess: ({ notification, ...count }) => {
      setUnread(queryClient, count);
      changeNotices(queryClient, (notice) =>
        notice.id === notification.id ? notification : notice,
      );
    },
  });
  const readAll = useMutation({
    mutationFn: markAllRead,
    onSuccess: (count) => {
      setUnread(queryClient, count);
      changeNotices(queryClient, (notice) => ({ ...notice, is_read: true }));
    },
  });

  return (
    // Escape is a shortcut: the bell closes it too.
    // oxlint-disable-next-line jsx-a11y/no-static-element-interactions
    <div
      ref={wrapRef}
      className="relative shrink-0"
      onKeyDown={(event) => {
        if (event.key === 'Escape' && open) {
          close();
          bellRef.current?.focus();
        }
      }}
    >
      <button
        ref={bellRef}
        type="button"
        aria-label={hasUnread ? 'Notifications (new)' : 'Notifications'}
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-controls={open ? panelId : undefined}
        onClick={() => setOpenKey(open ? null : key)}
        className={cn(
          'relative grid size-[38px] cursor-pointer place-items-center rounded-full transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink',
          // A phone's top bar is white too, so the circle has a line round it (Figma 01 – Mobile).
          // It stays white there while the panel is open (24 – Mobile).
          'max-md:bg-white max-md:ring-1 max-md:ring-line max-md:ring-inset',
          open ? 'bg-ink' : 'bg-white',
        )}
      >
        <img
          src={bellIcon}
          alt=""
          width={20}
          height={20}
          className={cn(open && 'md:brightness-0 md:invert')}
        />
        {hasUnread && (
          <span className="absolute top-[2.5px] left-7 size-2.5 rounded-full bg-danger shadow-[0_2px_5px_-1px_#0000001f]" />
        )}
      </button>
      {open && (
        <Panel
          id={panelId}
          unread={unread.data}
          isMarkingAll={readAll.isPending}
          onMarkAll={() => readAll.mutate()}
          onOpen={(notice) => {
            close();
            if (!notice.is_read) read.mutate(notice.id);
          }}
        />
      )}
    </div>
  );
}

function Panel({
  id,
  unread,
  isMarkingAll,
  onMarkAll,
  onOpen,
}: {
  id: string;
  unread?: Unread;
  isMarkingAll: boolean;
  onMarkAll: () => void;
  onOpen: (notice: Notice) => void;
}) {
  const titleId = useId();
  const list = useInfiniteQuery(notificationQueries.list());
  const notices = noticesOf(list.data);
  // The API's "1 h ago" is right when it answers. A panel left open counts on by itself.
  const [now, setNow] = useState<Date | null>(null);
  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 60_000);
    return () => clearInterval(timer);
  }, []);

  return (
    // Not modal: the page stays usable, and a click beside it closes it. On a phone the menu
    // button is right of the bell, so the panel is set against the screen, 4px from each side (24 – Mobile).
    <dialog
      open
      id={id}
      aria-labelledby={titleId}
      className="absolute top-[calc(100%+15px)] right-0 left-auto z-30 m-0 flex max-h-[min(490px,calc(100dvh-80px))] w-[400px] max-w-[calc(100vw-32px)] flex-col overflow-hidden rounded-2xl border border-line bg-white p-0 text-ink shadow-[0_8px_24px_0_#0000001a] max-md:fixed max-md:inset-x-1 max-md:top-[69px] max-md:max-h-[min(638px,calc(100dvh-81px))] max-md:w-auto max-md:max-w-none max-md:shadow-[0_8px_24px_0_#12120e14]"
    >
      <div className="flex shrink-0 items-center gap-2.5 px-5 py-4 max-md:gap-2 max-md:px-4">
        <h2
          id={titleId}
          className="text-[15px] leading-5 font-semibold max-md:text-base max-md:leading-[1.4]"
        >
          Notifications
        </h2>
        {unread?.unread_label && (
          <span className="rounded-full bg-danger-bg px-2 py-0.5 text-xs leading-4 text-danger max-md:leading-[1.4] max-md:font-medium">
            {unread.unread_label}
          </span>
        )}
        <button
          type="button"
          disabled={!unread?.unread_count || isMarkingAll}
          onClick={onMarkAll}
          className="ml-auto cursor-pointer rounded text-xs leading-4 font-medium text-ink underline underline-offset-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink disabled:cursor-default disabled:text-muted disabled:no-underline max-md:text-[13px] max-md:leading-[18px] max-md:disabled:opacity-60"
        >
          Mark all as read
        </button>
      </div>
      <div
        className="min-h-0 flex-1 overflow-y-auto overscroll-contain max-md:slim-scrollbar md:[scrollbar-width:thin]"
        onScroll={({ currentTarget: box }) => {
          const nearEnd =
            box.scrollTop + box.clientHeight >= box.scrollHeight - 120;
          if (
            nearEnd &&
            list.hasNextPage &&
            !list.isFetching &&
            !list.isFetchNextPageError
          )
            void list.fetchNextPage();
        }}
      >
        {notices.length > 0 ? (
          <ul>
            {notices.map((notice) => (
              <NoticeRow
                key={notice.id}
                notice={notice}
                time={
                  now ? noticeTime(notice.created_at, now) : notice.time_label
                }
                onOpen={onOpen}
              />
            ))}
          </ul>
        ) : (
          <div className="border-t border-line">
            <QueryMessage query={list} empty="No notifications yet." />
          </div>
        )}
        {list.isFetchingNextPage && (
          <p className="border-t border-line px-5 py-4 text-center text-[13px] text-muted">
            Loading…
          </p>
        )}
        {list.isFetchNextPageError && (
          <div className="flex justify-center gap-2 border-t border-line px-5 py-4 text-[13px] text-muted">
            <p role="alert">The older alerts did not load.</p>
            <button
              type="button"
              onClick={() => void list.fetchNextPage()}
              className="cursor-pointer font-medium text-ink underline underline-offset-2"
            >
              Try again
            </button>
          </div>
        )}
      </div>
    </dialog>
  );
}

/** Opens the request it is about, if there is one, and is read from then on. */
function NoticeRow({
  notice,
  time,
  onOpen,
}: {
  notice: Notice;
  /** "1 h ago" */
  time: string;
  onOpen: (notice: Notice) => void;
}) {
  const { icon, tone } = looks[notice.kind];
  const className = cn(
    'flex w-full cursor-pointer gap-3 px-5 pt-[15px] pb-3.5 text-left outline-none hover:bg-canvas focus-visible:bg-canvas focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ink max-md:py-3.5 max-md:pr-3.5 max-md:pl-4',
    !notice.is_read && 'bg-[#fafafa]',
  );
  const content = (
    <>
      <span
        className={cn(
          'grid size-9 shrink-0 place-items-center rounded-full',
          tone,
        )}
      >
        <img src={icon} alt="" width={18} height={18} />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-sm leading-[18px] font-semibold max-md:leading-5">
          {notice.title}
        </span>
        <span className="mt-[3px] block text-[13px] leading-[18px] text-body max-md:mt-0.5">
          {notice.body}
        </span>
        <span className="mt-0.5 block text-xs leading-4 text-muted max-md:leading-[1.4]">
          {time}
        </span>
      </span>
      {/* Kept when read, so the lines break in the same places (Figma 24a), but not on a phone. */}
      <span
        className={cn(
          '-mt-0.5 size-[7px] shrink-0 rounded-full max-md:size-2',
          notice.is_read ? 'max-md:hidden' : 'bg-danger',
        )}
      >
        {!notice.is_read && <span className="sr-only">Unread</span>}
      </span>
    </>
  );
  return (
    <li className="border-t border-line">
      {notice.booking_request ? (
        <Link
          to={`/booking-requests/${notice.booking_request.id}`}
          onClick={() => onOpen(notice)}
          className={className}
        >
          {content}
        </Link>
      ) : (
        <button
          type="button"
          onClick={() => onOpen(notice)}
          className={className}
        >
          {content}
        </button>
      )}
    </li>
  );
}

/**
 * The live stream: the bell gets its dot as an alert is made, and the screens load again.
 * An EventSource cannot send the access token, so it opens with a 60-second ticket, and with a
 * new one after it drops.
 */
function useNotificationStream() {
  const queryClient = useQueryClient();
  useEffect(() => {
    // Not in the tests' browser.
    if (typeof EventSource === 'undefined') return;
    let stopped = false;
    let source: EventSource | undefined;
    let retry: ReturnType<typeof setTimeout> | undefined;
    const data = (event: Event) =>
      JSON.parse((event as MessageEvent<string>).data) as unknown;

    const reconnect = () => {
      if (!stopped) retry = setTimeout(() => void connect(), 5000);
    };
    async function connect() {
      let url: string;
      try {
        url = (await streamTicket()).stream_url;
      } catch {
        return reconnect();
      }
      if (stopped) return;
      const stream = new EventSource(url);
      source = stream;
      // Connected, or the API's listener came back: something may have been missed.
      stream.addEventListener('ready', (event) => {
        setUnread(queryClient, data(event) as Unread);
        void reloadNotices(queryClient);
      });
      stream.addEventListener('notification', (event) => {
        const { notification, ...count } = data(event) as Unread & {
          notification: Notice;
        };
        setUnread(queryClient, count);
        addNotice(queryClient, notification);
        // A new request or a payment: the lists and the counters change too.
        void queryClient.invalidateQueries({ queryKey: bookingsKey });
      });
      // Read in another tab or on another device.
      stream.addEventListener('unread_count', (event) => {
        setUnread(queryClient, data(event) as Unread);
        void reloadNotices(queryClient);
      });
      // Disabled, or the password changed.
      stream.addEventListener('signed_out', () => {
        stopped = true;
        stream.close();
        void signOut({ ended: true });
      });
      stream.addEventListener('error', () => {
        stream.close();
        reconnect();
      });
    }

    void connect();
    return () => {
      stopped = true;
      clearTimeout(retry);
      source?.close();
    };
  }, [queryClient]);
}
