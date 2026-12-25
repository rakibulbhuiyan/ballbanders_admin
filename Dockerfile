# syntax=docker/dockerfile:1

# Multi-stage: deps → dev (local hot reload) → build → runtime.
# The runtime is nginx serving the built files, as a non-root user.

ARG NODE_VERSION=24

# ---- deps: every dependency, cached on the lockfile ----
FROM node:${NODE_VERSION}-bookworm-slim AS deps
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci

# ---- dev: source is mounted by docker-compose.override.yml ----
FROM deps AS dev
COPY . .
EXPOSE 5173
CMD ["npm", "run", "dev", "--", "--host", "0.0.0.0"]

# ---- build: type-check and bundle to dist/ ----
FROM deps AS build
# Vite writes VITE_ values into the bundle, so the API address is fixed at build time.
ARG VITE_API_URL=https://ballbanders.jumatechs.xyz
ENV VITE_API_URL=${VITE_API_URL}
COPY . .
RUN npm run build

# ---- runtime: the image promoted from staging to production ----
FROM nginxinc/nginx-unprivileged:1.29-alpine AS runtime
COPY docker/nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/dist /usr/share/nginx/html
EXPOSE 8080
