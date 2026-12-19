# Ballbanders Admin

The admin panel for Ballbanders: a browser app, desktop first, and it works on tablets and phones. It talks to
the API in [ballbanders-backend](https://github.com/Jumatechs-Software/ballbanders-backend).

React, TypeScript, Vite, Tailwind CSS, React Router and TanStack Query.

## Run it

You need Node 22.12 or newer, and the API running on `http://localhost:3000`
(`docker compose up -d` in the backend repo).

```bash
npm install
cp .env.example .env
npm run dev
```

Open http://localhost:5173. Sign in with an admin from the backend. The port is fixed
because the API only accepts calls from that address.

## Run it in Docker

Start the API first (`docker compose up -d` in the backend repo), then here:

```bash
docker compose up --build                            # dev server with hot reload
docker compose -f docker-compose.yml up -d --build   # the production image (nginx)
docker compose down
```

Both serve http://localhost:5173, the only origin the API accepts. The API address is
`VITE_API_URL` (default `http://localhost:3000`). The production image writes it into the
bundle at build time, so rebuild after changing it:

```bash
VITE_API_URL=https://api.example.com docker compose -f docker-compose.yml build
```

The compose project is `ballbanders-admin`, separate from the backend's `ballbanders`.

## Commands

| Command             | Use                                                        |
| ------------------- | ---------------------------------------------------------- |
| `npm run dev`       | Dev server with hot reload                                 |
| `npm run build`     | Type-check, then build to `dist/`                          |
| `npm run preview`   | Serve the build locally                                    |
| `npm run typecheck` | Types only                                                 |
| `npm run lint`      | Oxlint                                                     |
| `npm run format`    | Prettier                                                   |
| `npm test`          | Vitest                                                     |
| `npm run api:types` | Regenerate the API types. Run it after the backend changes |

## Folders

| Folder           | Holds                                                                 |
| ---------------- | --------------------------------------------------------------------- |
| `src/api`        | API client, errors, and `schema.d.ts` (generated, never edit by hand) |
| `src/app`        | Router and query client                                               |
| `src/components` | The app shell and shared components                                   |
| `src/lib`        | Formatting and small helpers                                          |
| `src/pages`      | One file per route                                                    |
| `src/styles`     | Tailwind and the design tokens                                        |
| `tests`          | Tests                                                                 |

Import from `src` with `@/`, for example `@/api/client`.

## Calling the API

```ts
useQuery({
  queryKey: ['settings'],
  queryFn: () => unwrap(api.GET('/admin/settings')),
});
```

Paths, bodies and responses are typed. A failed call throws an `ApiError`: branch on `code`,
show `message`. The rules every endpoint shares are in the backend's `docs/api.md`.
