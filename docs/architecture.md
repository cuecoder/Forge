# Forge — Architecture

This document describes Forge's system design and the rationale behind each
locked decision. It is the canonical reference for how the pieces fit together.

- [Overview](#overview)
- [Locked Decisions](#locked-decisions)
- [Repository Shape](#repository-shape)
- [Backend (NestJS monorepo)](#backend-nestjs-monorepo)
- [Database Architecture](#database-architecture)
- [Multi-Tenancy](#multi-tenancy)
- [RAG Pipeline](#rag-pipeline)
- [LLM Abstraction](#llm-abstraction)
- [Agent Core (AI SDK)](#agent-core-ai-sdk)
- [Dynamic API Tools](#dynamic-api-tools)
- [Chat & Streaming](#chat--streaming)
- [API Route Summary](#api-route-summary)
- [Frontend](#frontend)
- [Embeddable Widget](#embeddable-widget)
- [Shared Contracts](#shared-contracts)
- [Local Development](#local-development)
- [Deployment](#deployment)
- [Resolved Decisions](#resolved-decisions)

---

## Overview

Forge lets a user clone the project, set up an admin account, ingest knowledge
(document uploads and site crawls today; S3 / SharePoint configs are accepted
but their ingestion is not implemented yet) into pgvector, create agents that
combine knowledge bases and tools, expose any REST API (non-OAuth2) as a tool,
and ship an embeddable chatbot widget plus a built-in admin chat UI.

It is **multi-tenant with full database isolation** — each tenant gets a
dedicated Postgres database, provisioned automatically.

```
                         ┌──────────────────────────────┐
   end-user site         │            Forge             │
   ┌───────────┐  embed  │  ┌────────┐    ┌───────────┐ │
   │  <script> │◀───────▶│  │  web   │    │  widget   │ │
   └───────────┘         │  │ (admin)│    │ (Vite/    │ │
                         │  │ Vite/  │    │  Preact)  │ │
   admin browser ───────▶│  │ React) │    └─────┬─────┘ │
                         │  └───┬────┘          │       │
                         │      │  @forge/contracts      │
                         │   ┌──▼───────────────▼─────┐ │
                         │   │     backend/apps/api    │ │  SSE
                         │   │  auth · CRUD · chat     │◀──────────
                         │   └──┬──────────────┬──────┘ │
                         │      │              │        │
                         │  ┌───▼────┐    ┌────▼──────┐ │
                         │  │ @app/* │    │  BullMQ   │ │
                         │  │  libs  │    │  queues   │ │
                         │  └───┬────┘    └────┬──────┘ │
                         │      │              │        │
                         │      │         ┌────▼──────┐ │
                         │      │         │  worker   │ │
                         │      │         │  app      │ │
                         │      │         └────┬──────┘ │
                         └──────┼──────────────┼────────┘
                                │              │
                    ┌───────────▼──┐    ┌──────▼──────┐
                    │  Postgres    │    │   Redis     │
                    │  control DB  │    │  (BullMQ)   │
                    │  tenant DB×N │    └─────────────┘
                    │  (pgvector)  │
                    └──────────────┘
```

## Locked Decisions

| Area | Decision | Why |
|------|----------|-----|
| Repo shape | Single repo, thin pnpm workspace; backend is a NestJS native monorepo; `web`/`widget` separate Vite apps; the workspace links `backend/libs/contracts` as `@forge/contracts` | Backend shares DI/tooling — let Nest own its monorepo. The workspace exists only to share types across the FE↔BE seam. No Nx/Turbo lock-in for contributors. |
| Contracts | `backend/libs/contracts` (`@forge/contracts`, zod schemas + inferred types) | Single source of truth across Nest + Vite; validate on backend, type + reuse on frontend. Lives inside the backend tree so backend imports are direct, published to `web`/`widget` through the pnpm workspace. |
| Backend | NestJS — `api` app + separate `worker` app | Workers needed for long ingestion/provisioning; Nest monorepo runs both from shared libs. |
| Agent runtime | **Vercel AI SDK v5** — `@app/agent` owns the `streamText` tool loop directly | Mastra was replaced: it wraps the AI SDK anyway, and with per-request dynamic agents plus Forge's own conversation persistence the extra layer was dead weight. Any future swap is confined to `@app/agent`. |
| Jobs | BullMQ + Redis | NestJS-native, mature, dashboard available. |
| ORM | Drizzle | Lightweight, first-class dynamic-connection story, easy programmatic migrations against arbitrary tenant DBs, pgvector friendly. |
| Tenancy | Database-per-tenant | Strongest isolation; matches the "separate DB per tenant in a cluster" requirement. |
| Tenant connections | Dynamic — control DB holds encrypted conn strings, resolved per request, pooled (LRU) | Self-serve tenant creation needs runtime resolution, not boot-time config. |
| Provisioning | Auto via worker: create/claim DB → enable pgvector → run migrations → activate | Fully self-serve tenant onboarding; resumable step machine. |
| Vectors | pgvector inside each tenant DB (HNSW index, cosine) | Full data isolation per tenant. |
| LLM | Pluggable (Anthropic default, OpenAI, Ollama, `fake` for tests/CI) | Open-source users have different keys/local setups; `fake` enables offline e2e. |
| Auth | Built-in JWT (access token with `tid` tenant claim) + httpOnly refresh cookie + sessions, role-based (`owner`/`admin`/`member`) | Self-contained, no external IdP dependency for self-hosters. |
| UI | Untitled-UI tokens in Tailwind; Radix headless primitives only for interactive/overlay components | Untitled-UI is visual; Radix gives a11y/behavior; we own all styling. |
| Widget | Separate tiny Vite/Preact app → single `<script>` (`widget.js`, ~11 KB gzipped, 50 KB budget) | Small isolated bundle, shadow-DOM styles, no CSS leak onto host sites. |
| Local dev | Docker Compose, one command, HMR for all apps | "Clone and up" developer experience. |

## Repository Shape

```
forge/
  backend/                       NestJS native monorepo (own package.json, nest-cli.json)
    apps/
      api/                       REST + SSE chat, auth, setup, admin CRUD, public widget surface
      worker/                    BullMQ consumers: provision-tenant, ingest, crawl, embed
    libs/                        Nest libs, imported as @app/* (contracts as @forge/contracts)
      agent/                     Agent factory + chat streaming (AI SDK streamText tool loop)
      common/                    zod env config, crypto, guards, SSE utils, SSRF guard, queue names
      contracts/                 @forge/contracts — shared zod schemas + inferred types (workspace pkg)
      db/                        Drizzle schemas (control + tenant), migrations, connection manager
      llm/                       Provider registry + adapters (anthropic / openai / ollama / fake)
      rag/                       Extraction, chunking, embedding, retrieval, ingestion sources
      tools/                     Dynamic API-tool compiler + SSRF-guarded HTTP executor
  web/                           Vite + React admin console
  widget/                        Vite + Preact embeddable chat → single dist/widget.js
  docker/                        api/worker/web Dockerfiles + nginx.conf (SPA + /api proxy + widget.js)
  docker-compose.yml             prod-style: postgres, redis, api, worker, web (nginx)
  docker-compose.dev.yml         dev overlay: bind mounts, HMR, published DB ports, widget dev server
  pnpm-workspace.yaml            links web, widget, backend, backend/libs/contracts
```

**Boundaries:**

- **`backend/`** is a self-contained NestJS monorepo. `agent / common / db /
  llm / rag / tools` are Nest libs shared by `api` + `worker` via `@app/*`
  path aliases in `backend/tsconfig.json`.
- **There is no `packages/` folder.** The shared contracts package lives at
  `backend/libs/contracts` and is linked into the pnpm workspace so `web`,
  `widget`, and `backend` all import the same `@forge/contracts`. It has its
  own build (`tsc` → `dist/`) because the frontends consume compiled output.
- **pnpm workspace** exists only to link the top-level projects and the
  contracts package. It does not manage backend internals — Nest does.
- Backend-only code goes in `backend/libs/*`; frontend-only code goes in
  `web/`. Shared enums/constants fold into `@forge/contracts`.

## Backend (NestJS monorepo)

Two deployable apps share the libs:

- **`apps/api`** — HTTP/REST with global prefix `/api/v1` (health probes
  `/healthz` and `/readyz` are unprefixed): authentication, first-run setup,
  tenant/user/agent/KB/document/data-source/tool/conversation CRUD, admin chat
  (SSE), the public widget surface, dashboard stats, and job status. Enqueues
  BullMQ jobs.
- **`apps/worker`** — BullMQ consumers for the `provision-tenant`, `ingest`,
  `crawl`, and `embed` queues. Job payloads carry `tenantId` to resolve the
  correct tenant DB.

Libs (`@app/*`): `agent`, `common`, `db`, `llm`, `rag`, `tools` (plus
`@forge/contracts`). See each section below and the corresponding doc under
`docs/`.

## Database Architecture

Two schema sets, both defined in `@app/db`.

### Control DB (single, global)

- `tenants` — id, name, slug, status, `db_name`, **encrypted DB connection
  string**, provisioning error, timestamps.
- `users` — admin/operator identities, argon2id password hash, role, `tenant_id`.
- `sessions` — refresh-token sessions (hashed tokens).
- `invites` — pending team invitations.
- `provisioning_jobs` — step/status tracking for tenant provisioning.
- `tenant_db_pool` — pre-created databases claimable in
  `TENANT_DB_CREATE_MODE=pre-created`.
- `platform_settings`, `llm_provider_configs` — platform defaults and
  per-provider API keys (encrypted).

### Tenant DB (one per tenant, replicated schema)

- `knowledge_bases`, `documents`, `chunks` (pgvector `embedding` column,
  HNSW index), `ingestion_runs`.
- `agents`, `agent_tools`, `agent_knowledge_bases`, `tools`, `tool_secrets`.
- `agent_public_tokens`, `agent_widget_configs` — widget publishing.
- `conversations`, `messages`, `usage_daily`.
- `data_sources` — upload / url_crawl / s3 / sharepoint configs.
- `tenant_meta` — embedding dimension, schema version.

## Multi-Tenancy

See [tenancy.md](./tenancy.md) for the full walkthrough.

### Connection Manager (`@app/db`)

- A singleton control-DB pool is created at boot.
- `TenantConnectionManager`: given a `tenantId`, decrypt the connection string
  from the control DB, then lazily create and cache a Drizzle client +
  `pg.Pool` (LRU cache bounded by `TENANT_POOL_MAX`, default 20).
- Admin requests resolve the tenant from the JWT's `tid` claim:
  `TenantContextMiddleware` binds an AsyncLocalStorage tenant context after
  `JwtAuthGuard` verifies the token.
- Public widget requests resolve the tenant from the `pub_` token itself (it
  embeds the tenant id) — no JWT involved.
- Worker jobs resolve the same way using `tenantId` from the payload.

### Auto-Provisioning flow (worker)

```
admin runs first-time setup (or owner creates a tenant)
   └─ control DB row (status = provisioning) + provisioning_jobs row
   └─ enqueue `provision-tenant` (BullMQ)
            │
            ▼  worker (resumable step machine; each step idempotent)
   creating_database    CREATE DATABASE  — or claim a row from tenant_db_pool
   enabling_extension   CREATE EXTENSION IF NOT EXISTS vector
   migrating            Drizzle migrate() from code + embedding-dim resize + tenant_meta
   finalizing           encrypt + store conn string, tenant status = active
```

Migrations run via Drizzle's `migrate()` **from code**, not the CLI, so the
worker can target arbitrary tenant DBs. Tenant migration files are versioned
in `backend/libs/db/src/tenant/migrations`.

## RAG Pipeline

See [rag.md](./rag.md).

- **Ingestion sources** implement a pluggable connector interface
  (`fetch() → RawDocument[]`): file upload and site crawl are implemented;
  S3 and SharePoint sources are placeholders that reject with
  `NOT_IMPLEMENTED`.
- **Worker queues**: `ingest` (and `crawl` for url sources) → extract text
  (pdf/docx/html/text) → chunk (recursive splitter, per-KB size/overlap,
  defaults 1000/150) → hand each document to `embed` → store vectors in the
  tenant DB `chunks.embedding`.
- **Document statuses**: `pending → extracting → chunking → embedding →
  ready` (or `failed`).
- **Retrieval**: embed the query → pgvector cosine KNN (`<=>`) within the
  tenant DB, filtered by the agent's knowledge bases → top-k chunks returned
  to the model through a built-in `search_knowledge_base` tool.

## LLM Abstraction

See [llm-providers.md](./llm-providers.md).

- `ProviderRegistryService` (`@app/llm`) resolves an AI SDK `LanguageModel`
  for chat and an `EmbeddingClient` for embeddings.
- Chat providers: `anthropic` (default, `claude-opus-4-8`), `openai`,
  `ollama` (OpenAI-compatible endpoint), `fake` (deterministic, network-free —
  used by CI/e2e). Embedding providers: `openai`, `ollama`, `fake`.
- Selection is config-driven: platform defaults (env + control-DB settings)
  with per-agent provider/model override. API keys saved in the admin settings
  UI are stored encrypted in the control DB and take precedence over env vars.

## Agent Core (AI SDK)

See [agents.md](./agents.md).

Forge runs agents directly on the **Vercel AI SDK v5** — there is no separate
agent framework. Mastra was dropped: it is itself a wrapper over the AI SDK,
and Forge's requirements (per-request dynamic agents built from per-tenant
databases, plus its own conversation persistence) left the extra layer with
nothing to do. Everything model-facing is confined to `@app/agent`, so
swapping runtimes later touches one lib.

- Agents are **built dynamically per request/job**, never statically
  registered: `AgentFactoryService.buildAgent({ db, agentRow, credentials,
  defaults })` assembles
  - the resolved `LanguageModel` (per-agent provider/model override or
    platform default),
  - the system prompt from the agent row,
  - **tools** = the agent's enabled API-tool rows compiled by `@app/tools`
    into AI SDK tools (secrets stay encrypted until a tool actually runs),
  - a built-in `search_knowledge_base` retrieval tool when retrieval is
    enabled and knowledge bases are attached.
- `ChatStreamService` runs the turn with `streamText` — the AI SDK owns the
  tool-calling loop, bounded by the agent's `maxToolSteps` via
  `stopWhen: stepCountIs(...)` — and pipes `fullStream` parts to SSE.

## Dynamic API Tools

See [tools.md](./tools.md).

- A tool is an HTTP request template stored in the tenant DB: method, URL
  template, headers, query params, body template, auth (`none` / `api_key` /
  `bearer` / `basic` — **no OAuth2 flow**), typed input fields, response
  mapping, timeout.
- `ToolCompilerService.compile(...)` turns a stored definition into an AI SDK
  tool: a zod input schema built from the input fields + an `execute()` that
  renders `{placeholder}` inputs and `{{secret:key}}` credentials, then runs
  the request through an SSRF-guarded HTTP executor (private/link-local
  address ranges blocked, redirects re-validated, DNS pinned;
  `TOOL_EGRESS_ALLOWLIST` can exempt hosts).
- Pre-built connectors ship as a catalog of templates users instantiate.
- Secrets are stored encrypted in the tenant DB (`tool_secrets`) and injected
  at execute time — never exposed to the LLM.

## Chat & Streaming

- Admin chat: `POST /api/v1/chat` (JWT). Public widget chat:
  `POST /api/v1/public/chat` (`pub_` token, rate-limited, origin-checked,
  tool events redacted).
- Resolve tenant + agent → `@app/agent` builds the agent → `streamText` runs
  the loop: model streams text, calls tools (including retrieval), results
  feed back in, repeat until the model stops or `maxToolSteps` is hit.
- The turn is persisted in the tenant DB (`conversations`, `messages` with
  tool calls/results/citations/usage, and `usage_daily` aggregates), including
  partial turns on abort or failure.

### SSE chat protocol

Both chat endpoints speak the same wire protocol (frozen in
`@forge/contracts` `chat-events.ts`). Each event is one JSON object per SSE
`data:` line; the stream ends with a literal `data: [DONE]` sentinel (not
JSON — check for it before parsing). Order within a turn: `message_start`,
then any interleaving of `token` / `tool_call_start` / `tool_call_result` /
`rag_sources`, then `message_complete` (or `error`), then `[DONE]`.

| Event | Payload | Meaning |
|-------|---------|---------|
| `message_start` | `conversationId`, `messageId` | Turn accepted; ids assigned |
| `token` | `delta` | Incremental assistant text |
| `tool_call_start` | `toolCallId`, `toolName`, `args` | Model invoked a tool (redacted on the widget surface) |
| `tool_call_result` | `toolCallId`, `toolName`, `result`, `isError`, `durationMs?` | Tool finished (redacted on the widget surface) |
| `rag_sources` | `citations[]` | Retrieval ran; citation snippets (streams on both surfaces) |
| `message_complete` | `messageId`, `content`, `toolCalls?`, `citations?`, `usage?`, `finishReason?` | Final assembled message |
| `error` | `code`, `message` | Turn failed after headers were flushed |

## API Route Summary

All routes below are prefixed with `/api/v1`. Request/response shapes live in
`@forge/contracts`.

| Area | Routes |
|------|--------|
| Health | `GET /healthz`, `GET /readyz` *(unprefixed)* |
| Setup | `GET /setup/status`, `POST /setup` (first-run: creates tenant + owner, enqueues provisioning) |
| Auth | `POST /auth/login`, `POST /auth/refresh`, `POST /auth/logout`, `GET /auth/me`, `POST /auth/accept-invite` |
| Tenants | `POST /tenants`, `GET /tenants/:id`, `PATCH /tenants/:id`, `DELETE /tenants/:id` |
| Users & invites | `GET /users`, `PATCH /users/:id`, `DELETE /users/:id`, `GET /users/invites`, `POST /users/invites`, `DELETE /users/invites/:id` |
| Agents | `GET /agents`, `POST /agents`, `GET /agents/:id`, `PATCH /agents/:id`, `DELETE /agents/:id`, `POST /agents/:id/publish`, `POST /agents/:id/rotate-token`, `DELETE /agents/:id/publish`, `PATCH /agents/:id/widget` |
| Knowledge bases | `GET /knowledge-bases`, `POST /knowledge-bases`, `GET /knowledge-bases/:id`, `PATCH /knowledge-bases/:id`, `DELETE /knowledge-bases/:id` |
| Documents | `GET /knowledge-bases/:kbId/documents`, `GET /knowledge-bases/:kbId/ingestion-status`, `GET /documents/:id`, `DELETE /documents/:id` |
| Data sources | `GET/POST /knowledge-bases/:kbId/data-sources`, `PATCH /data-sources/:id`, `DELETE /data-sources/:id`, `POST /data-sources/:id/upload`, `POST /data-sources/:id/sync` |
| Tools | `GET /tools`, `POST /tools`, `GET /tools/:id`, `PATCH /tools/:id`, `DELETE /tools/:id`, `PUT /tools/:id/secrets`, `POST /tools/:id/test` |
| Connectors | `GET /connectors`, `POST /connectors/:slug/instantiate` |
| Chat | `POST /chat` (SSE) |
| Conversations | `GET /conversations`, `GET /conversations/:id`, `GET /conversations/:id/messages`, `DELETE /conversations/:id` |
| Dashboard | `GET /dashboard/stats` |
| Jobs | `GET /jobs/:id` (provisioning job status/progress) |
| LLM settings | `GET /settings/llm`, `PUT /settings/llm`, `POST /settings/llm/test` |
| Public (widget) | `OPTIONS /public/*`, `GET /public/widget/config`, `POST /public/chat` (SSE) — `pub_` token auth |

Rate limits: admin API 300 requests/min per client (Redis-backed), login 5/min;
public chat is limited per token (widget config, default 20/min) and per IP
(60/min).

## Frontend

### `web/` (admin console)

- Vite + React Router + TanStack Query + Tailwind. Imports `@forge/contracts`.
- Routes: `/register` (first-run setup wizard, only while the instance has no
  users), `/login`, `/forgot-password`, `/dashboard`, `/agents` (+ builder),
  `/knowledge` (+ KB detail with sources/documents/ingestion status), `/tools`
  (+ builder + `/tools/catalog` connector catalog), `/conversations` (+
  detail), `/settings/{profile,team,providers,tenant,api}`, and the chat shell
  at `/agent/:agentId[/c/:conversationId]`.

### UI library — Untitled-UI in Tailwind

Lives under `web/src/ui`.

- Tailwind config encodes Untitled-UI **design tokens**: color scales (gray +
  brand + semantic), spacing, border-radius scale, shadows, Inter font, sizes.
- **Pure-Tailwind, no primitive** for static components: Button, Input,
  Badge, Card, Avatar, form fields.
- **Radix headless primitives only where behavior is hard** (focus trap,
  keyboard nav, ARIA, portals): Dialog, Dropdown Menu, Select, Popover, Tabs,
  Toast, Tooltip, Collapsible — styled fully to Untitled-UI tokens.
- `tailwind-merge` + `cva` for variants.

## Embeddable Widget

See [widget-embed.md](./widget-embed.md).

- Tiny Preact app rendering into a **shadow DOM** (no CSS in or out), built to
  a single `dist/widget.js` (~11 KB gzipped; a 50 KB budget is enforced by
  `widget/scripts/check-size.mjs`).
- Configured via script data attributes (`data-agent-token`, `data-position`,
  `data-accent`, `data-title`); fetches the rest of its config by public
  token; talks to the public chat API over SSE.
- Fails silently by design — a missing token or any boot error must never
  break the host page.

## Shared Contracts

`backend/libs/contracts` → `@forge/contracts`:

- Zod schemas for every API request/response + shared enums/domain constants
  (statuses, roles, providers, the SSE chat events).
- Types inferred (`z.infer`) → one source of truth. The backend validates with
  them (`ZodValidationPipe`); the frontends import the types and reuse schemas
  for form validation.

## Local Development

See [self-hosting.md](./self-hosting.md).

`docker-compose.yml` (base, prod-style) services: `postgres`
(`pgvector/pgvector:pg16`, hosts the control DB + all tenant DBs in one
cluster), `redis`, `api`, `worker`, and `web` (nginx serving the built admin
SPA + `widget.js`, proxying `/api/`).

`docker-compose.dev.yml` overlay: publishes Postgres/Redis ports
(5432/6379), bind-mounts the repo, and runs watch-mode dev commands — Vite
HMR for `web` (5173) and `widget` (5174), `nest start --watch` for
`api`/`worker`. Requires `pnpm install` on the host first. One command:

```bash
docker compose -f docker-compose.yml -f docker-compose.dev.yml up
```

## Deployment

- Production Dockerfiles under `docker/`: `api.Dockerfile`,
  `worker.Dockerfile`, and `web.Dockerfile` (multi-stage; nginx serves the
  SPA, `/widget.js`, and proxies `/api/` SSE-safely).
- Terraform / one-click cloud deploy remains **future** work.

## Resolved Decisions

Previously open items, resolved during implementation:

1. **Tenant resolution channel** — JWT `tid` claim for the admin surface
   (verified by `JwtAuthGuard`, bound to AsyncLocalStorage by
   `TenantContextMiddleware`); scoped `pub_` public tokens for the widget.
   A public token has the shape `pub_<22-char tenant id><32 random chars>` —
   it embeds the tenant id, so the public guard resolves the tenant DB without
   any JWT. Only a sha256 hash of the token is stored.
2. **Secret encryption** — app-level AES-256-GCM (`CryptoService` in
   `@app/common`). Payload format `v1.<iv>.<authTag>.<ciphertext>` (base64
   parts), key from `SECRETS_ENCRYPTION_KEY` (32 bytes, hex or base64).
   Used for tenant connection strings, LLM provider API keys, tool secrets,
   and data-source credentials.
3. **Tenant DB creation** — both modes shipped behind
   `TENANT_DB_CREATE_MODE`: `create` (default) runs `CREATE DATABASE` via
   `TENANT_DB_ADMIN_URL`; `pre-created` claims an unclaimed row from the
   control DB's `tenant_db_pool` table (`FOR UPDATE SKIP LOCKED`, retry-safe)
   for clusters where the app may not create databases.
