<div align="center">

# Forge

**Build production-grade RAG AI agents in minutes.**

Clone it, set up admin, ingest your knowledge, wire up tools, and ship an
embeddable chatbot — self-hosted, multi-tenant, open source.

</div>

---

## What is Forge?

Forge is an open-source platform for building, deploying, and embedding
retrieval-augmented (RAG) AI agents. You bring your documents and APIs; Forge
gives you a knowledge base, an agent builder, a tool builder, and a drop-in
chat widget.

A typical journey:

1. **Clone & set up admin** — one Docker command brings the whole stack up;
   a first-run wizard creates your admin account and provisions your tenant's
   dedicated database.
2. **Ingest knowledge** — upload documents or crawl a site. Forge extracts,
   chunks, embeds, and stores it in pgvector.
3. **Build an agent** — pick a model, write a system prompt, attach knowledge
   bases, and select tools.
4. **Add tools** — turn any REST API (api-key / bearer / basic auth — no
   OAuth2 flow) into a tool the agent can call. Connector catalog included.
5. **Embed** — publish the agent and drop a single `<script>` tag on any
   site, or chat in the built-in agent UI.

## Features

- **RAG knowledge bases** — document upload (PDF/DOCX/HTML/text/Markdown/
  JSON) and site crawl → pgvector semantic search with streamed citations.
- **Agent builder** — system prompt + knowledge bases + tools + per-agent
  model config, streamed over SSE with a bounded tool-calling loop.
- **Dynamic API tools** — any REST API becomes a tool; SSRF-guarded
  execution, encrypted credentials, pre-built connector templates.
- **Embeddable widget** — single-script chat bubble (~11 KB gzipped),
  shadow-DOM styles, per-agent origin allowlists and rate limits.
- **Multi-tenant** — full isolation with a dedicated Postgres database per
  tenant, auto-provisioned by a resumable worker.
- **Pluggable LLMs** — Claude (default), OpenAI, Ollama, plus a
  deterministic `fake` provider for offline e2e/CI.
- **One-command local dev** — Docker Compose with live HMR across every app.

## Status

The core platform is implemented and verified end to end:

- First-run setup → tenant database provisioning → login (JWT + refresh
  sessions, roles, team invites).
- Document upload and site crawl → extract → chunk → embed → ready, with
  per-document status tracking.
- Admin chat over SSE with retrieval citations and visible tool calls;
  conversation history and usage aggregates persisted per tenant.
- Public widget chat with scoped `pub_` tokens, per-agent origin
  enforcement, rate limiting, and tool-call redaction.
- Dynamic API tools + connector catalog (GitHub, Slack webhook, OpenWeather,
  JSONPlaceholder demo, generic REST) with an in-console test runner.
- The full pipeline runs offline with the `fake` LLM provider; the backend
  ships an extensive jest suite (`cd backend && pnpm test`).

Not yet: S3/SharePoint ingestion (configs accepted, fetchers are
placeholders), scheduled re-syncs, tenant migration backfill for existing
tenants, Terraform deploy.

## Tech Stack

| Layer | Choice |
|-------|--------|
| Backend | NestJS 11 native monorepo (`api` + `worker` apps, `@app/*` libs) |
| Agent runtime | [Vercel AI SDK v5](https://ai-sdk.dev) — `@app/agent` owns the `streamText` tool loop; agents built per request |
| Jobs | BullMQ + Redis |
| Database | PostgreSQL + [pgvector](https://github.com/pgvector/pgvector), Drizzle ORM |
| Tenancy | Database-per-tenant, dynamic connections, auto-provisioning |
| Frontend | Vite + React + TypeScript + Tailwind (Lakehouse design system) |
| Widget | Vite + Preact → single `<script>` bundle |
| Shared contracts | `@forge/contracts` (`backend/libs/contracts`, zod schemas + inferred types) |
| LLM | Pluggable: Anthropic / OpenAI / Ollama / fake (CI) |
| Orchestration | Docker Compose (dev + prod-style) · Terraform (future) |

## Repository Layout

```
forge/
  backend/            NestJS native monorepo
    apps/api          REST + SSE chat, auth, setup, admin CRUD, public widget API
    apps/worker       BullMQ consumers: provision-tenant, ingest, crawl, embed
    libs/agent        Agent factory + chat streaming (AI SDK tool loop)
    libs/common       zod env config, crypto, guards, SSE utils, SSRF guard
    libs/contracts    @forge/contracts — shared zod schemas + types (FE ↔ BE)
    libs/db           Drizzle schemas (control + tenant), conn manager, migrations
    libs/llm          Provider registry (anthropic/openai/ollama/fake)
    libs/rag          Extraction, chunking, embedding, retrieval, sources
    libs/tools        Dynamic API-tool compiler + guarded HTTP executor
  web/                Vite + React admin console + marketing site + docs viewer
  widget/             Vite + Preact embeddable chat → widget.js
  docker/             api/worker/web Dockerfiles + nginx.conf
  docs/               Documentation (source of truth, mirrored into web/public/docs-content)
```

See [docs/architecture.md](./docs/architecture.md) for the full design, the
rationale behind each decision, and the API route + SSE protocol reference.

## Quickstart

> Requires Docker + Docker Compose. Node 22+/pnpm only for host development
> and tests.

```bash
git clone <your-fork-url> forge && cd forge
cp .env.example .env            # set keys; generate your own SECRETS_ENCRYPTION_KEY
docker compose up --build
```

This builds and starts Postgres (pgvector), Redis, `api`, `worker`, and `web`
(nginx serving the marketing site, admin console, docs viewer, and
`widget.js`, proxying `/api/`). Open `http://localhost:8080` for the landing
page, `http://localhost:8080/docs` to browse the documentation in-app, or go
straight to `http://localhost:8080/register` to run the setup wizard. No LLM
keys? Set `LLM_DEFAULT_PROVIDER=fake` and `EMBEDDING_PROVIDER=fake` to run
everything offline.

For hot-reload development (apps on the host, databases in Docker), see
[docs/getting-started.md](./docs/getting-started.md) ·
[docs/self-hosting.md](./docs/self-hosting.md).

## Documentation

Browsable in-app once the stack is up: `/docs` (GitBook-style viewer) and
`/architecture.html`. Same content, readable here too:

| Doc | What it covers |
|-----|----------------|
| [Architecture](./docs/architecture.md) | System design, locked decisions, API routes, SSE protocol |
| [Getting Started](./docs/getting-started.md) | Run it locally, first agent |
| [Self-Hosting](./docs/self-hosting.md) | Compose, full env var table, production checklist |
| [Tenancy](./docs/tenancy.md) | DB-per-tenant, connections, provisioning |
| [RAG](./docs/rag.md) | Ingestion, chunking, embedding, retrieval |
| [Agents](./docs/agents.md) | Agent factory, AI SDK tool loop, chat stream |
| [Tools](./docs/tools.md) | Dynamic API tools, connectors, SSRF guard |
| [LLM Providers](./docs/llm-providers.md) | Pluggable provider config |
| [Widget Embed](./docs/widget-embed.md) | Embeddable chat on any site |
| [Contributing](./CONTRIBUTING.md) | Dev setup, conventions, PR flow |

## License

[Apache 2.0](./LICENSE) © cuecoder
