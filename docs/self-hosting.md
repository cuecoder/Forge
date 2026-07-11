# Self-Hosting

How to run Forge yourself — local dev and production notes.

## Compose files

| File | Purpose |
|------|---------|
| `docker-compose.yml` | Base, prod-style: `postgres` (pgvector), `redis`, `api`, `worker`, `web` (nginx serving the admin SPA + `widget.js`, proxying `/api/`) |
| `docker-compose.dev.yml` | Dev overlay: publishes Postgres/Redis ports, bind-mounts the repo, runs HMR/watch dev commands, adds a `widget` dev server |

### Dev (HMR)

```bash
pnpm install    # the overlay runs from host node_modules
docker compose -f docker-compose.yml -f docker-compose.dev.yml up
```

- `web` (5173) / `widget` (5174) → Vite HMR.
- `api` (3000) / `worker` → `nest start --watch`.
- `postgres` (5432) / `redis` (6379) → published to the host.

### Production-style (built images)

```bash
docker compose up --build
```

Uses the multi-stage Dockerfiles under `docker/` (compiled output, no
bind-mounts). The `web` container listens on host port **8080**: nginx serves
the SPA and `/widget.js`, and proxies `/api/` to the `api` container with
SSE-safe settings (no buffering, long read timeout).

## Environment variables

Copy `.env.example` to `.env`. Every variable is validated with zod at boot
(`backend/libs/common/src/config/env.schema.ts`) — the app fails fast on a
missing or invalid value. The compose files override the connection URLs to
point at the `postgres`/`redis` containers.

| Variable | Default | Purpose |
|----------|---------|---------|
| `NODE_ENV` | `development` | `development` \| `production` \| `test`. `test` forces the fake LLM provider. |
| `API_PORT` | `3000` | Port the API listens on. |
| `CONTROL_DATABASE_URL` | — (required) | Control DB: tenants, users, sessions, encrypted secrets, provisioning state. |
| `TENANT_DB_ADMIN_URL` | — (required) | Admin/base connection the provisioner uses to create tenant DBs (and whose credentials/host tenant DB URLs are derived from in `create` mode). |
| `TENANT_DB_CREATE_MODE` | `create` | `create` = provisioner runs `CREATE DATABASE`; `pre-created` = claim an empty DB from the `tenant_db_pool` control table. |
| `TENANT_DB_PREFIX` | `forge_t_` | Name prefix for created tenant databases. |
| `TENANT_POOL_MAX` | `20` | Max cached tenant DB connection pools (LRU). |
| `REDIS_URL` | `redis://localhost:6379` | BullMQ queues, API rate limiting, widget rate limiting. |
| `JWT_SECRET` | — (required, ≥ 32 chars) | Signing secret for access tokens. |
| `JWT_ACCESS_TTL` | `15m` | Access token lifetime. |
| `JWT_REFRESH_TTL` | `30d` | Refresh token / session lifetime (httpOnly cookie). |
| `SECRETS_ENCRYPTION_KEY` | — (required) | 32-byte key (64 hex chars or base64) for AES-256-GCM encryption of tenant conn strings, provider API keys, tool secrets. Generate: `openssl rand -hex 32`. |
| `LLM_DEFAULT_PROVIDER` | `anthropic` | Default chat provider: `anthropic` \| `openai` \| `ollama` \| `fake`. |
| `LLM_DEFAULT_CHAT_MODEL` | `claude-opus-4-8` | Default chat model for the default provider. |
| `EMBEDDING_PROVIDER` | `openai` | Embedding provider: `openai` \| `ollama` \| `fake`. |
| `EMBEDDING_MODEL` | `text-embedding-3-small` | Embedding model name. |
| `EMBEDDING_DIM` | `1536` | Embedding vector dimension (must match the model; applied to tenant DBs at provision time). |
| `ANTHROPIC_API_KEY` | — (optional) | Anthropic key; can also be saved encrypted via the settings UI. |
| `OPENAI_API_KEY` | — (optional) | OpenAI key; can also be saved encrypted via the settings UI. |
| `OLLAMA_BASE_URL` | — (optional; adapter default `http://localhost:11434`) | Ollama endpoint (`host.docker.internal` reaches the host from containers). |
| `PUBLIC_WEB_ORIGIN` | `http://localhost:5173` | Admin web origin(s) for CORS (comma-separated). |
| `PUBLIC_API_URL` | `http://localhost:3000` | API base URL as seen by browsers (used for embed snippets/links). |
| `UPLOAD_DIR` | `./uploads` | Directory for uploaded files (containers mount a volume at `/app/uploads`). |
| `UPLOAD_MAX_BYTES` | `26214400` (25 MB) | Per-file upload size limit. |
| `TOOL_EGRESS_ALLOWLIST` | — (optional) | Comma-separated hostnames exempted from the tool executor's SSRF/private-address checks. |
| `LOG_LEVEL` | `info` | Pino log verbosity: `trace` … `error`. |

## Database

- One Postgres instance (cluster) hosts the **control DB** and every **tenant
  DB**. Image: `pgvector/pgvector:pg16` so `CREATE EXTENSION vector` works.
- Control DB migrations run on `api`/`worker` boot.
- Tenant DB migrations run programmatically by the worker during
  provisioning — see [Tenancy](./tenancy.md).
- If your cluster does not allow the app to run `CREATE DATABASE`, use
  `TENANT_DB_CREATE_MODE=pre-created` and seed the `tenant_db_pool` control
  table with empty databases (encrypted connection URLs).

## Backups

Back up the **control DB** (tenants, users, encrypted secrets, provisioning
state) and **every tenant DB** — a tenant DB is the only place that tenant's
documents, vectors, agents, and conversations live. Also back up the uploads
volume if you need original files for re-ingestion.

## Production checklist

- [ ] Set a strong `JWT_SECRET` (≥ 32 random chars) and your own
      `SECRETS_ENCRYPTION_KEY` — never ship the sample key from
      `.env.example`. Losing/rotating the encryption key orphans every
      stored secret and tenant connection string.
- [ ] Terminate **TLS** at a reverse proxy in front of the `web` container
      (nginx inside it serves plain HTTP on port 80 and already proxies
      `/api/` SSE-safely). Set `PUBLIC_WEB_ORIGIN`/`PUBLIC_API_URL` to your
      public HTTPS URLs. Refresh cookies are `secure` when
      `NODE_ENV=production`.
- [ ] Do **not** run the `fake` LLM provider in production — it returns
      canned deterministic output. Configure a real provider key.
- [ ] Configure per-agent widget **allowed origins** so published widgets
      only work on your sites.
- [ ] Rate limiting ships enabled (Redis-backed): 300 req/min per client on
      the admin API, 5/min on login, per-token (default 20/min, configurable
      1–600) + 60/min per IP on public widget chat. Tune the widget limit per
      agent in its widget config.
- [ ] Use managed Postgres (with pgvector) and managed Redis where possible.
- [ ] Back up the control DB, all tenant DBs, and the uploads volume.
- [ ] Ship logs somewhere durable (structured pino JSON on stdout;
      `LOG_LEVEL=info`).

## Future: Terraform

A one-click cloud deploy via Terraform (one stack per deployable) is planned
but not yet part of the repo.
