# syntax=docker/dockerfile:1

# ---------------------------------------------------------------------------
# Build stage: install workspace dependencies, build contracts, widget, web.
# ---------------------------------------------------------------------------
FROM node:22-slim AS build

ENV COREPACK_ENABLE_DOWNLOAD_PROMPT=0

RUN corepack enable && corepack prepare pnpm@10.12.1 --activate

WORKDIR /app

# Manifests first so the dependency layer caches across source-only changes.
COPY pnpm-workspace.yaml pnpm-lock.yaml package.json ./
COPY backend/package.json backend/
COPY backend/libs/contracts/package.json backend/libs/contracts/
COPY web/package.json web/
COPY widget/package.json widget/

RUN pnpm install --no-frozen-lockfile

COPY . .

RUN pnpm --dir backend/libs/contracts build \
 && pnpm --dir widget build \
 && pnpm --dir web build

# ---------------------------------------------------------------------------
# Runtime stage: static assets served by nginx (SPA fallback + /api proxy).
# ---------------------------------------------------------------------------
FROM nginx:1.27-alpine AS runtime

COPY docker/nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/web/dist /usr/share/nginx/html
COPY --from=build /app/widget/dist/widget.js /usr/share/nginx/html/widget.js

EXPOSE 80
