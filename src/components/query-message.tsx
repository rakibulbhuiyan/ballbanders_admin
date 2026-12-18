import { errorMessage } from '@/api/errors';

/** What a table or card shows instead of rows: loading, failed (with Try again) or empty. */
export function QueryMessage({
  query,
  empty,
}: {
  query: { isPending: boolean; error: unknown; refetch: () => unknown };
  empty: string;
}) {
  return (
    <div className="flex flex-col items-center gap-2 px-4 py-10 text-center text-sm text-muted">
      {query.isPending ? (
        <p>Loading…</p>
      ) : query.error ? (
        <>
          <p role="alert">{errorMessage(query.error)}</p>
          <button
            type="button"
            onClick={() => void query.refetch()}
            className="cursor-pointer font-medium text-ink underline underline-offset-2"
          >
            Try again
          </button>
        </>
      ) : (
        <p>{empty}</p>
      )}
    </div>
  );
}
