import {
  infiniteQueryOptions,
  queryOptions,
  type InfiniteData,
  type QueryClient,
} from '@tanstack/react-query';
import { api } from './client';
import { unwrap } from './errors';
import type { paths } from './schema';

type NoticePage =
  paths['/admin/notifications']['get']['responses'][200]['content']['application/json'];
/** One alert in the panel: "New request R-1053". */
export type Notice = NoticePage['results'][number];
export type NoticeKind = Notice['kind'];
/** The bell's dot and the "4 new" badge. */
export type Unread =
  paths['/admin/notifications/unread-count']['get']['responses'][200]['content']['application/json'];

export const notificationsKey = ['notifications'] as const;
const unreadKey = [...notificationsKey, 'unread-count'] as const;
const listKey = [...notificationsKey, 'list'] as const;

export const notificationQueries = {
  unread: () =>
    queryOptions({
      queryKey: unreadKey,
      queryFn: () => unwrap(api.GET('/admin/notifications/unread-count')),
    }),
  /** Newest first, 20 at a time. */
  list: () =>
    infiniteQueryOptions({
      queryKey: listKey,
      queryFn: ({ pageParam }) =>
        unwrap(
          api.GET('/admin/notifications', {
            params: { query: { page: pageParam, page_size: 20 } },
          }),
        ),
      initialPageParam: 1,
      getNextPageParam: (last, _pages, page) =>
        last.next === null ? undefined : page + 1,
    }),
};

export const markRead = (id: string) =>
  unwrap(
    api.POST('/admin/notifications/{id}/read', { params: { path: { id } } }),
  );

export const markAllRead = () =>
  unwrap(api.POST('/admin/notifications/read-all'));

/** Opens the live stream for 60 seconds: an EventSource cannot send the access token. */
export const streamTicket = () =>
  unwrap(api.POST('/admin/notifications/stream-ticket'));

/** The rows of every page that is loaded, each once: a page can repeat a row that moved down. */
export const noticesOf = (data: InfiniteData<NoticePage> | undefined) => {
  const seen = new Set<string>();
  return (data?.pages ?? [])
    .flatMap(({ results }) => results)
    .filter(({ id }) => !seen.has(id) && seen.add(id));
};

/** What the API answered about the bell. */
export function setUnread(
  queryClient: QueryClient,
  { unread_count, unread_label }: Unread,
) {
  queryClient.setQueryData(unreadKey, { unread_count, unread_label });
}

/** Changes the rows the panel has loaded. */
export function changeNotices(
  queryClient: QueryClient,
  change: (notice: Notice) => Notice,
) {
  queryClient.setQueryData<InfiniteData<NoticePage, number>>(
    listKey,
    (data) =>
      data && {
        ...data,
        pages: data.pages.map((page) => ({
          ...page,
          results: page.results.map(change),
        })),
      },
  );
}

/** A new alert from the stream, at the top of the panel. */
export function addNotice(queryClient: QueryClient, notice: Notice) {
  queryClient.setQueryData<InfiniteData<NoticePage, number>>(
    listKey,
    (data) => {
      const [first, ...rest] = data?.pages ?? [];
      if (!data || !first || first.results.some(({ id }) => id === notice.id))
        return data;
      return {
        ...data,
        pages: [
          {
            ...first,
            count: first.count + 1,
            results: [notice, ...first.results],
          },
          ...rest,
        ],
      };
    },
  );
}

/** The panel loads again: something may have been missed, or read somewhere else. */
export const reloadNotices = (queryClient: QueryClient) =>
  queryClient.invalidateQueries({ queryKey: listKey });
