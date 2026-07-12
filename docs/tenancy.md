# Tenancy

Forge is **multi-tenant with full database isolation**: each tenant gets a
dedicated Postgres database, provisioned automatically. This document covers
the schema split, dynamic connections, and the provisioning flow.

> Lives in `@app/db`. See also [architecture.md](./architecture.md).

## Why database-per-tenant

- **Strongest isolation** — one tenant's documents, vectors, agents, and
  conversations never share tables (or a database) with another's.
- **pgvector per tenant** — each tenant's embeddings live in their own DB; no
  cross-tenant filtering to get wrong.
- **Clean lifecycle** — drop a tenant = drop a database.

Trade-off: connection management and migrations are more involved. Forge
handles both (below).

## Two schema sets

### Control DB (single, global)

| Table | Holds |
|-------|-------|
| `tenants` | id, name, slug, status, `db_name`, **encrypted DB connection string**, provisioning error |
| `users` | admin/operator identities, argon2id password hash, role, `tenant_id` |
| `sessions` | refresh-token sessions (sha256-hashed tokens) |
| `invites` | pending team invitations |
| `provisioning_jobs` | per-step provisioning status tracking |
| `tenant_db_pool` | pre-created databases claimable in `pre-created` mode |
| `platform_settings`, `llm_provider_configs` | platform defaults, encrypted LLM API keys |

### Tenant DB (one per tenant, identical schema)

| Table | Holds |
|-------|-------|
| `knowledge_bases`, `documents`, `chunks`, `ingestion_runs` | RAG data; `chunks.embedding` is pgvector (HNSW index) |
| `agents`, `agent_tools`, `agent_knowledge_bases`, `tools`, `tool_secrets` | agent + tool definitions, encrypted tool credentials |
| `agent_public_tokens`, `agent_widget_configs` | widget publishing (hashed tokens, origin allowlists, theme, rate limit) |
| `conversations`, `messages`, `usage_daily` | chat history + usage aggregates |
| `data_sources` | upload / url_crawl / s3 / sharepoint configs |
| `tenant_meta` | embedding dimension, schema version |

## Connection Manager

`TenantConnectionManager` (in `@app/db`):

1. A **singleton control-DB pool** is created at boot.
2. On a tenant-scoped operation, the tenant's connection string is read from
   the control DB and **decrypted** (AES-256-GCM).
3. A Drizzle client + `pg.Pool` is **lazily created and cached** per tenant
   in an LRU cache bounded by `TENANT_POOL_MAX` (default 20); evicted entries
   close their pools.

### Resolving the tenant

- **Admin API requests** — the access token carries a `tid` claim.
  `JwtAuthGuard` verifies the JWT, then `TenantContextMiddleware` binds
  `{ tenantId, userId, role }` into an AsyncLocalStorage context for the rest
  of the request.
- **Public widget requests** — the `pub_` token embeds the tenant id
  (`pub_<22-char tenant><32 random>`), so `PublicTokenGuard` resolves the
  tenant DB directly from the token — no JWT, no shared context.
- **Worker jobs** — `tenantId` travels in the job payload; the worker
  resolves the same way (no request scope).

```
request ──▶ JwtAuthGuard ──▶ tid claim ──▶ tenantContext (ALS)
                                              │
                                              ▼
                              TenantConnectionManager.get(tenantId)
                                              │
                                  cached Drizzle client (tenant DB)
```

## Auto-Provisioning

First-run setup (`POST /setup`) — or an owner creating a tenant — inserts a
control-DB row with `status = provisioning` plus a `provisioning_jobs` row,
and enqueues `provision-tenant` (BullMQ). The worker runs a **resumable step
machine**; each step records its status on the job and is idempotent, so a
failed job is simply retried from the top and completed work is skipped:

```
queued
  │
  ▼
creating_database    create mode:      CREATE DATABASE "forge_t_<tenant id>"
  │                  pre-created mode: claim a row from tenant_db_pool
  ▼
enabling_extension   CREATE EXTENSION IF NOT EXISTS vector
  │
  ▼
migrating            Drizzle migrate() from code; resize chunks.embedding to
  │                  EMBEDDING_DIM if it differs; record embedding_dim +
  │                  schema_version in tenant_meta
  ▼
finalizing           encrypt + store the tenant DB URL; tenant status = active
  │
  ▼
completed            (any failure → job + tenant status = failed, error recorded)
```

`GET /jobs/:id` reports the job's step and coarse progress — the setup wizard
polls it while the first tenant provisions.

### The two creation modes (`TENANT_DB_CREATE_MODE`)

- **`create`** (default) — the provisioner runs `CREATE DATABASE` through
  `TENANT_DB_ADMIN_URL`. The database name is `TENANT_DB_PREFIX` + the tenant
  id (validated as a safe identifier) and is persisted on the tenant row so
  retries never create a second database. The tenant's connection URL reuses
  the admin URL's credentials/host with the new database name.
- **`pre-created`** — for clusters where the app may not create databases.
  Operators seed the control DB's `tenant_db_pool` table with empty databases
  (encrypted connection URLs). The provisioner claims one unclaimed row with
  `FOR UPDATE SKIP LOCKED` (safe under concurrent workers); retries reuse the
  row already claimed by the tenant. When the pool is empty, provisioning
  fails with a clear "seed more databases" error.

- Migrations run with Drizzle's `migrate()` **programmatically** (not the
  CLI) so the worker can target arbitrary tenant databases.
- Tenant migration files are versioned in
  `backend/libs/db/src/tenant/migrations`.

## Adding new tenant tables

1. Edit the tenant Drizzle schema in `backend/libs/db/src/tenant/schema/`.
2. Generate a migration: `pnpm --dir backend db:generate:tenant`.
3. New tenants get it at provision time; a backfill pass for existing tenant
   DBs is _(planned)_ — until then, apply pending tenant migrations to
   existing tenants operationally.

## Secrets at rest

Everything sensitive in both schema sets — tenant connection strings, LLM
provider API keys, tool secrets, data-source credentials — is encrypted
app-level with AES-256-GCM (`CryptoService`), payload format
`v1.<iv>.<authTag>.<ciphertext>`, key from `SECRETS_ENCRYPTION_KEY`. Public
widget tokens and refresh tokens are stored only as sha256 hashes.
