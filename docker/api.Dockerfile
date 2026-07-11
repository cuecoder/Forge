# syntax=docker/dockerfile:1

# ---------------------------------------------------------------------------
# Build stage: install workspace dependencies, build contracts then backend.
# node:22-slim (glibc) so argon2 resolves a prebuilt binary — no toolchain.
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
 && pnpm --dir backend build

# ---------------------------------------------------------------------------
# Runtime stage: workspace node_modules + compiled output only.
# ---------------------------------------------------------------------------
FROM node:22-slim AS runtime

ENV NODE_ENV=production

# wget is used by the container healthcheck (not shipped with slim images).
RUN apt-get update \
 && apt-get install -y --no-install-recommends wget \
 && rm -rf /var/lib/apt/lists/*

WORKDIR /app

COPY --from=build --chown=node:node /app/package.json ./package.json
COPY --from=build --chown=node:node /app/node_modules ./node_modules
COPY --from=build --chown=node:node /app/backend/package.json ./backend/package.json
COPY --from=build --chown=node:node /app/backend/node_modules ./backend/node_modules
COPY --from=build --chown=node:node /app/backend/dist ./backend/dist
COPY --from=build --chown=node:node /app/backend/libs/db/src/control/migrations ./backend/libs/db/src/control/migrations
COPY --from=build --chown=node:node /app/backend/libs/db/src/tenant/migrations ./backend/libs/db/src/tenant/migrations
COPY --from=build --chown=node:node /app/backend/libs/contracts/package.json ./backend/libs/contracts/package.json
COPY --from=build --chown=node:node /app/backend/libs/contracts/node_modules ./backend/libs/contracts/node_modules
COPY --from=build --chown=node:node /app/backend/libs/contracts/dist ./backend/libs/contracts/dist

# Owned upload dir so the named volume inherits correct permissions.
RUN mkdir -p /app/uploads && chown node:node /app/uploads

USER node

EXPOSE 3000

HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 \
  CMD wget -qO- http://localhost:3000/healthz || exit 1

CMD ["node", "backend/dist/apps/api/apps/api/src/main.js"]
