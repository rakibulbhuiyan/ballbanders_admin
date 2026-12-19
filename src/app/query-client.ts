import { QueryClient } from '@tanstack/react-query';
import { ApiError } from '@/api/errors';
import { session } from '@/api/session';

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      // A 4xx gives the same answer every time, so only retry network and server errors.
      retry: (failures, error) =>
        failures < 2 && !(error instanceof ApiError && error.status < 500),
    },
  },
});

// Nothing one admin loaded may show for the next one.
session.subscribe(() => {
  if (!session.isSignedIn()) queryClient.clear();
});
