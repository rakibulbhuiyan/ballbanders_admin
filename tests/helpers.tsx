import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render } from '@testing-library/react';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { vi } from 'vitest';
import { routes } from '@/app/router';
import { ToastProvider } from '@/components/toast';

type Reply = { status: number; body?: unknown };

/**
 * Replaces fetch: each call to `path` answers with the next reply in its list.
 * Returns the mock, so tests can read what was sent.
 */
export function mockApi(replies: Record<string, Reply[]>) {
  const fetchMock = vi.fn(
    async (input: RequestInfo | URL, init?: RequestInit) => {
      const request =
        input instanceof Request ? input : new Request(input, init);
      const path = new URL(request.url).pathname;
      const reply = replies[path]?.shift();
      if (!reply)
        throw new Error(`No mocked reply for ${request.method} ${path}`);
      return new Response(
        reply.body === undefined ? null : JSON.stringify(reply.body),
        {
          status: reply.status,
          headers: { 'Content-Type': 'application/json' },
        },
      );
    },
  );
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
}

/**
 * Replaces fetch with one function per call, such as "GET /admin/events". It gets the body and
 * the query, and returns the answer, or a Response for an error. Returns the calls that were made.
 */
export function serveApi(
  handlers: Record<string, (body: unknown, query: URLSearchParams) => unknown>,
) {
  const calls: { name: string; body: unknown }[] = [];
  vi.stubGlobal(
    'fetch',
    vi.fn(async (request: Request) => {
      const url = new URL(request.url);
      const name = `${request.method} ${url.pathname}`;
      const text = await request.text();
      const body = text ? (JSON.parse(text) as unknown) : undefined;
      calls.push({ name, body });
      const handler = handlers[name];
      if (!handler) throw new Error(`Not mocked: ${name}`);
      const reply = handler(body, url.searchParams);
      return reply instanceof Response ? reply : Response.json(reply);
    }),
  );
  return calls;
}

/** The whole app at `path`, with a fresh query cache. */
export function renderApp(path: string) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  const router = createMemoryRouter(routes, { initialEntries: [path] });
  render(
    <QueryClientProvider client={queryClient}>
      <ToastProvider>
        <RouterProvider router={router} />
      </ToastProvider>
    </QueryClientProvider>,
  );
  return router;
}
