import { useEffect } from 'react';
import { useMutation, useQuery } from '@tanstack/react-query';
import { Link, Outlet, useSearchParams } from 'react-router';
import {
  BOOKING_TABS,
  bookingQueries,
  exportBookings,
  type BookingTab,
} from '@/api/bookings';
import { errorMessage } from '@/api/errors';
import closeIcon from '@/assets/auth/icon-close.svg';
import { ActionMenu, type MenuItem } from '@/components/action-menu';
import { PageHeading, PhoneSearch } from '@/components/app-shell';
import { BookingTable, BookingTabs } from '@/components/booking-table';
import { compactButtonClass } from '@/components/button';
import { Pagination } from '@/components/pagination';
import { useToast } from '@/components/toast';
import { cn } from '@/lib/cn';
import { count } from '@/lib/format';
import { usePhone } from '@/lib/use-phone';

const PAGE_SIZE = 10;

/** The address of a search, tab and page, without the defaults. */
function toParams(search: string, tab: BookingTab, page: number) {
  return {
    ...(search && { search }),
    ...(tab !== 'all' && { tab }),
    ...(page > 1 && { page: String(page) }),
  };
}

/**
 * Figma 02 to 04c, and 25c when it shows the results of a search. The search, tab and page are
 * in the address, so Back and reload keep them.
 */
export function BookingRequestsPage() {
  const phone = usePhone();
  const toast = useToast();
  const [params, setParams] = useSearchParams();
  const search = params.get('search')?.trim() ?? '';
  const tab: BookingTab =
    BOOKING_TABS.find(({ value }) => value === params.get('tab'))?.value ??
    'all';
  const page = Math.max(1, Math.floor(Number(params.get('page'))) || 1);

  const list = useQuery(
    bookingQueries.list({ search, tab, page, pageSize: PAGE_SIZE }),
  );
  const counts = useQuery(bookingQueries.counts(search));
  const total = list.data?.count ?? 0;
  const lastPage = Math.max(1, Math.ceil(total / PAGE_SIZE));

  // The only request on the last page has left this tab: go back to a page that exists.
  const pastTheEnd =
    list.isSuccess && !list.isPlaceholderData && page > lastPage;
  useEffect(() => {
    if (pastTheEnd)
      setParams(toParams(search, tab, lastPage), { replace: true });
  }, [pastTheEnd, search, tab, lastPage, setParams]);

  const csv = useMutation({
    mutationFn: () => exportBookings(tab, search),
    onSuccess: (file) =>
      toast(`${file.name} downloaded · ${count(file.count, 'request')}`),
    onError: (error) => toast(errorMessage(error), 'error'),
  });
  const clearSearch = () => setParams(toParams('', tab, 1));
  // The tab and page stay behind the drawer.
  const newBooking = {
    pathname: '/booking-requests/new',
    search: params.toString(),
  };

  // On a phone the header's buttons are in a ⋯ menu (Figma 02 – Mobile).
  const phoneMenu: MenuItem[] = [
    { label: 'Export CSV', onSelect: () => csv.mutate() },
    {
      label: '+ New booking',
      to: `${newBooking.pathname}${newBooking.search && `?${newBooking.search}`}`,
    },
  ];
  // The results of a search have a lower header, with a link only (Figma 25c – Mobile).
  const phoneResults = phone && search !== '';

  return (
    <div className="flex flex-col gap-4 max-md:gap-6">
      <div className="flex flex-col gap-4">
        <PageHeading title="Booking requests">
          Review each request, check the match time and field, then approve. A
          booking is confirmed only when Stripe records the deposit.
        </PageHeading>
        <PhoneSearch />
      </div>
      <section className="rounded-2xl bg-white max-md:-mx-3 max-md:overflow-hidden">
        <div
          className={cn(
            'flex min-h-[60px] flex-wrap items-center gap-3 border-b border-line px-4 py-2 max-md:flex-nowrap max-md:border-b-0 max-md:px-3',
            phoneResults && 'max-md:min-h-11',
          )}
        >
          <h2
            className={cn(
              'flex-1 text-lg leading-[1.45] font-semibold max-md:text-base',
              search ? 'min-w-0 wrap-anywhere' : 'whitespace-nowrap',
            )}
          >
            {search ? `Results for “${search}”` : 'All requests'}
          </h2>
          {phoneResults ? (
            <button
              type="button"
              onClick={clearSearch}
              className="shrink-0 cursor-pointer rounded-xs text-sm leading-5 font-medium underline underline-offset-4 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink"
            >
              Clear search
            </button>
          ) : phone ? (
            <ActionMenu
              variant="card"
              label="Actions for the requests"
              items={phoneMenu}
              disabled={csv.isPending}
            />
          ) : (
            <>
              <button
                type="button"
                disabled={csv.isPending}
                aria-busy={csv.isPending || undefined}
                onClick={() => csv.mutate()}
                className={cn(compactButtonClass.outline, 'px-4!')}
              >
                Export CSV
              </button>
              {search ? (
                <button
                  type="button"
                  onClick={clearSearch}
                  className="flex h-9 shrink-0 cursor-pointer items-center gap-1.5 rounded-full bg-canvas pr-3 pl-4 text-sm font-medium hover:brightness-95 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink"
                >
                  Clear search
                  <img src={closeIcon} alt="" width={16} height={16} />
                </button>
              ) : (
                <Link
                  to={newBooking}
                  className={cn(compactButtonClass.primary, 'px-4!')}
                >
                  + New booking
                </Link>
              )}
            </>
          )}
        </div>
        <div className="flex flex-col gap-4 p-4 pb-6 max-md:gap-3 max-md:p-0">
          <BookingTabs
            active={tab}
            counts={counts.data}
            onChange={(next) => setParams(toParams(search, next, 1))}
          />
          {/* On a phone the table has no card border, so the last row gets its line here. */}
          <div
            className={cn(total > 0 && 'max-md:border-b max-md:border-line')}
          >
            <BookingTable query={list} />
          </div>
          {total > 0 && !(phoneResults && lastPage === 1) && (
            <Pagination
              page={Math.min(page, lastPage)}
              pageSize={PAGE_SIZE}
              total={total}
              className="max-md:px-3 max-md:pt-3 max-md:pb-5"
              onChange={(next) => setParams(toParams(search, tab, next))}
            />
          )}
        </div>
      </section>
      {/* The New booking drawer. */}
      <Outlet />
    </div>
  );
}
