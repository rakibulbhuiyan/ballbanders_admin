import { useQuery } from '@tanstack/react-query';
import { api } from '@/api/client';
import { unwrap } from '@/api/errors';

/** Placeholder until the first screen is built: shows whether the API is reachable. */
export function HomePage() {
  const { isPending, isError } = useQuery({
    queryKey: ['ready'],
    queryFn: () => unwrap(api.GET('/ready')),
  });

  return (
    <main className="grid min-h-dvh place-content-center gap-2 text-center">
      <h1 className="text-2xl font-semibold">Ballbanders Admin</h1>
      <output className="text-gray-600">
        {isPending
          ? 'Connecting to the API…'
          : isError
            ? 'The API is not reachable.'
            : 'The API is connected.'}
      </output>
    </main>
  );
}
