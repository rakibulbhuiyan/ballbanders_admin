import { useEffect } from 'react';
import { useMutation, useQuery } from '@tanstack/react-query';
import { Link, useSearchParams } from 'react-router';
import {
  BOOKING_TABS,
  bookingQueries,
  exportBookings,
  type BookingTab,
} from '@/api/bookings';
import { errorMessage } from '@/api/errors';
import { PageHeading } from '@/components/app-shell';
import { BookingTable, BookingTabs } from '@/components/booking-table';
import { compactButtonClass } from '@/components/button';
import { Pagination } from '@/components/pagination';
import { useToast } from '@/components/toast';
import { cn } from '@/lib/cn';
import { count } from '@/lib/format';

const PAGE_SIZE = 10;

/** The address of a tab and page, without the defaults. */
function toSearch(tab: BookingTab, page: number) {
  return {
    ...(tab !== 'all' && { tab }),
    ...(page > 1 && { page: String(page) }),
  };
}

/** Figma 02 to 04c. The tab and page are in the address, so Back and reload keep them. */
export function BookingRequestsPage() {
  const toast = useToast();
  const [params, setParams] = useSearchParams();
  const tab: BookingTab =
    BOOKING_TABS.find(({ value }) => value === params.get('tab'))?.value ??
    'all';
  const page = Math.max(1, Math.floor(Number(params.get('page'))) || 1);

  const list = useQuery(
    bookingQueries.list({ tab, page, pageSize: PAGE_SIZE }),
  );
  const counts = useQuery(bookingQueries.counts());
  const total = list.data?.count ?? 0;
  const lastPage = Math.max(1, Math.ceil(total / PAGE_SIZE));

  // The only request on the last page has left this tab: go back to a page that exists.
  const pastTheEnd =
    list.isSuccess && !list.isPlaceholderData && page > lastPage;
  useEffect(() => {
    if (pastTheEnd) setParams(toSearch(tab, lastPage), { replace: true });
  }, [pastTheEnd, tab, lastPage, setParams]);

  const csv = useMutation({
    mutationFn: exportBookings,
    onSuccess: (file) =>
      toast(`${file.name} downloaded · ${count(file.count, 'request')}`),
    onError: (error) => toast(errorMessage(error), 'error'),
  });

  return (
    <div className="flex flex-col gap-4">
      <PageHeading title="Booking requests">
        Review each request, check the match time and field, then approve. A
        booking is confirmed only when Stripe records the deposit.
      </PageHeading>
      <section className="rounded-2xl bg-white">
        <div className="flex min-h-[60px] flex-wrap items-center gap-3 border-b border-line px-4 py-2">
          <h2 className="flex-1 text-lg leading-[1.45] font-semibold whitespace-nowrap">
            All requests
          </h2>
          <button
            type="button"
            disabled={csv.isPending}
            aria-busy={csv.isPending || undefined}
            onClick={() => csv.mutate(tab)}
            className={cn(compactButtonClass.outline, 'px-4!')}
          >
            Export CSV
          </button>
          <Link
            to="/booking-requests/new"
            className={cn(compactButtonClass.primary, 'px-4!')}
          >
            + New booking
          </Link>
        </div>
        <div className="flex flex-col gap-4 p-4 pb-6">
          <BookingTabs
            active={tab}
            counts={counts.data}
            onChange={(next) => setParams(toSearch(next, 1))}
          />
          <BookingTable query={list} />
          {total > 0 && (
            <Pagination
              page={Math.min(page, lastPage)}
              pageSize={PAGE_SIZE}
              total={total}
              onChange={(next) => setParams(toSearch(tab, next))}
            />
          )}
        </div>
      </section>
    </div>
  );
}
