import { keepPreviousData, queryOptions } from '@tanstack/react-query';
import { api } from './client';
import { ApiError, unwrap } from './errors';
import type { paths } from './schema';

export type EventRow =
  paths['/admin/events']['get']['responses'][200]['content']['application/json']['results'][number] & {
    /**
     * The days an admin does not cover (Figma 19c · Coverage days): "2026-10-25". Not in the API
     * yet, so the name is a proposal and the section stays hidden until events have it.
     */
    unavailable_days?: string[];
  };
export type EventAction = EventRow['actions'][number];
export type EventImage = NonNullable<EventRow['image']>;
export type EventBody =
  paths['/admin/events']['post']['requestBody']['content']['application/json'];
export type EventChanges =
  paths['/admin/events/{id}']['patch']['requestBody']['content']['application/json'];

export const eventsKey = ['events'] as const;

export const eventQueries = {
  list: (query: { page: number; pageSize: number; search?: string }) =>
    queryOptions({
      queryKey: [...eventsKey, 'list', query],
      queryFn: () =>
        unwrap(
          api.GET('/admin/events', {
            params: {
              query: {
                search: query.search || undefined,
                page: query.page,
                page_size: query.pageSize,
              },
            },
          }),
        ),
      // Keeps the table in place while the next page loads.
      placeholderData: keepPreviousData,
    }),
  leagues: () =>
    queryOptions({
      queryKey: ['leagues'],
      queryFn: () =>
        unwrap(
          api.GET('/admin/leagues', { params: { query: { page_size: 100 } } }),
        ),
    }),
};

const byId = (id: string) => ({ params: { path: { id } } });

export const createEvent = (body: EventBody) =>
  unwrap(api.POST('/admin/events', { body }));

export const updateEvent = (id: string, body: EventChanges) =>
  unwrap(api.PATCH('/admin/events/{id}', { ...byId(id), body }));

/** Both answer with the toast message. */
export const closeBookings = (id: string) =>
  unwrap(api.POST('/admin/events/{id}/close-bookings', byId(id)));
export const openBookings = (id: string) =>
  unwrap(api.POST('/admin/events/{id}/open-bookings', byId(id)));

const MAX_IMAGE_BYTES = 5 * 1024 * 1024;

/** Sent as soon as a file is picked. The event is then saved with the id of the image. */
export async function uploadEventImage(file: File) {
  // The API says the same, but only after the whole file is sent.
  if (file.size > MAX_IMAGE_BYTES)
    throw new ApiError(413, 'image_too_large', 'Images can be up to 5 MB.');
  return unwrap(
    api.POST('/admin/event-images', {
      // The generated type of a file is a string.
      body: { file: file as unknown as string },
      bodySerializer: () => {
        const form = new FormData();
        form.append('file', file);
        return form;
      },
    }),
  );
}
