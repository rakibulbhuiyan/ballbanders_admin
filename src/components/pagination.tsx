import chevronLeft from '@/assets/admin/icon-chevron-left.svg';
import chevronRight from '@/assets/admin/icon-chevron-right.svg';
import { cn } from '@/lib/cn';
import { count } from '@/lib/format';

/** 1 … 4 5 6 … 12: the first, the last, and the ones around the current page. */
function pageList(page: number, pages: number) {
  const shown = Array.from({ length: pages }, (_, index) => index + 1).filter(
    (n) => n === 1 || n === pages || Math.abs(n - page) <= 1,
  );
  return shown.flatMap((n, index) =>
    n - (shown[index - 1] ?? n) > 1 ? [null, n] : [n],
  );
}

const circle =
  'grid size-[34px] cursor-pointer place-items-center rounded-full border text-[13px] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink disabled:cursor-not-allowed disabled:opacity-40';

/** Figma "Pagination": "Showing 1–10 of 23 requests" and the page buttons. */
export function Pagination({
  page,
  pageSize,
  total,
  noun = 'request',
  className,
  onChange,
}: {
  page: number;
  pageSize: number;
  total: number;
  /** What is counted. */
  noun?: string;
  className?: string;
  onChange: (page: number) => void;
}) {
  const pages = Math.max(1, Math.ceil(total / pageSize));
  const first = (page - 1) * pageSize + 1;
  const last = Math.min(page * pageSize, total);
  return (
    // On a phone the buttons are centred, with the count under them (Figma 02 – Mobile).
    <div
      className={cn(
        'flex flex-wrap items-center justify-between gap-3 pt-2 pb-1 max-md:flex-col-reverse max-md:justify-center max-md:gap-4',
        className,
      )}
    >
      <p className="text-[13px] text-muted max-md:text-center">
        {`Showing ${first}–${last} of ${count(total, noun)}`}
      </p>
      <nav aria-label="Pages" className="flex items-center gap-2">
        <button
          type="button"
          aria-label="Previous page"
          disabled={page <= 1}
          onClick={() => onChange(page - 1)}
          className={cn(circle, 'border-line bg-white')}
        >
          <img src={chevronLeft} alt="" width={16} height={16} />
        </button>
        {pageList(page, pages).map((n, index) =>
          n === null ? (
            <span key={`gap-${index}`} className="text-[13px] text-muted">
              …
            </span>
          ) : (
            <button
              key={n}
              type="button"
              aria-label={`Page ${n}`}
              aria-current={n === page ? 'page' : undefined}
              onClick={() => onChange(n)}
              className={cn(
                circle,
                n === page
                  ? 'border-ink bg-ink font-semibold text-white'
                  : 'border-line bg-white font-medium text-ink',
              )}
            >
              {n}
            </button>
          ),
        )}
        <button
          type="button"
          aria-label="Next page"
          disabled={page >= pages}
          onClick={() => onChange(page + 1)}
          className={cn(circle, 'border-line bg-white')}
        >
          {/* Figma draws this icon pointing left and turns it round. */}
          <img
            src={chevronRight}
            alt=""
            width={16}
            height={16}
            className="rotate-180"
          />
        </button>
      </nav>
    </div>
  );
}
