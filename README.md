# Ballbanders Admin

The admin panel for Ballbanders: a browser app, desktop first, and it works on tablets and phones. It talks to
the API in [ballbanders-backend](https://github.com/Jumatechs-Software/ballbanders-backend).

React, TypeScript, Vite, Tailwind CSS, React Router and TanStack Query.

## Run it

You need Node 22.12 or newer. The app calls the API on the server,
`https://ballbanders.jumatechs.xyz`, so nothing else has to run.

```bash
npm install
cp .env.example .env
npm run dev
```

Open http://localhost:5173 and sign in with an admin from the server. The API only accepts
calls from its `ADMIN_WEB_URL`, so a local run reaches it only while that is
`http://localhost:5173`.

## Live

The app runs on Vercel at https://ballbandars.vercel.app. In the Vercel project, set the
environment variable `VITE_API_URL` to `https://ballbanders.jumatechs.xyz`, then redeploy:
Vite writes it into the bundle at build time.

## Run it in Docker

```bash
docker compose up --build                            # dev server with hot reload
docker compose -f docker-compose.yml up -d --build   # the production image (nginx)
docker compose down
```

Both serve http://localhost:5173. The API address is `VITE_API_URL` (default
`https://ballbanders.jumatechs.xyz`). The production image writes it into the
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
