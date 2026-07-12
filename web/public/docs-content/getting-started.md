# Getting Started

This guide gets Forge running locally and walks through building your first
agent.

## Prerequisites

- **Docker** + **Docker Compose** — runs the whole stack.
- **Node 22+** and **pnpm** — only needed to run the apps on the host
  (hot-reload development) and for tests/tooling.

## 1. Clone and configure

```bash
git clone <your-fork-url> forge && cd forge
cp .env.example .env
```

Edit `.env`:

- Generate your own `SECRETS_ENCRYPTION_KEY` (`openssl rand -hex 32`) and set
  a long random `JWT_SECRET` (≥ 32 chars).
- Set at least one LLM provider key. For the default (Claude) plus OpenAI
  embeddings:

```dotenv
LLM_DEFAULT_PROVIDER=anthropic
ANTHROPIC_API_KEY=sk-ant-...
EMBEDDING_PROVIDER=openai
OPENAI_API_KEY=sk-...
```

No keys at hand? `LLM_DEFAULT_PROVIDER=fake` and `EMBEDDING_PROVIDER=fake`
run the full pipeline offline with a deterministic provider (demos/tests
only). See [LLM Providers](./llm-providers.md) for Ollama and other setups.

## 2. Bring the stack up

```bash
docker compose up --build
```

Builds the images under `docker/` and starts everything in containers:

| Service | Purpose | URL/Port |
|---------|---------|----------|
| `postgres` | Control DB + tenant DBs (pgvector) | internal only |
| `redis` | BullMQ queues + rate limiting | internal only |
| `api` | NestJS API (REST + SSE chat) | `localhost:3000` |
| `worker` | Background jobs (provision, ingest, crawl, embed) | — |
| `web` | Admin console + `widget.js` via nginx (proxies `/api/`) | `http://localhost:8080` |

Postgres and Redis ports are not published to the host. For hot reload during
development, run the apps on the host instead — see
[Working outside Docker](#working-outside-docker).

## 3. First-run setup

Open the admin console and go to **`/register`**
(`http://localhost:8080/register`; `http://localhost:5173/register` when
running `web` on the host). The setup wizard — only reachable while
the instance has no users — creates your admin (owner) account and your first
tenant, then triggers [auto-provisioning](./tenancy.md) of the tenant's
dedicated database. When provisioning completes, log in at `/login`.

## 4. Ingest knowledge

Create a **knowledge base** (chunk size/overlap and embedding config are set
per KB), then add a **data source**:

- **Upload** documents — PDF, DOCX, HTML, plain text, Markdown, or JSON.
- **Site crawl** — a root URL with max depth/pages and include/exclude
  patterns; the crawler is same-origin and honors `robots.txt`.

(S3 and SharePoint source configs exist in the API but their ingestion is not
implemented yet.)

Forge enqueues ingestion jobs (extract → chunk → embed → store in pgvector).
Watch per-document status (`pending → extracting → chunking → embedding →
ready`) in the knowledge base view. See [RAG](./rag.md).

## 5. Build an agent

Create an **agent** and configure:

- **Model** — provider + model (defaults to the platform default).
- **System prompt** — the agent's instructions.
- **Knowledge bases** — which KBs it can retrieve from (plus retrieval top-k).
- **Tools** — which API tools it can call (see step 6).

See [Agents](./agents.md).

## 6. Add a tool _(optional)_

Turn any REST API into a tool: method, URL template, headers/query params,
auth (`api_key` / `bearer` / `basic` — no OAuth2 flow), typed input fields,
and a response mapping. Or instantiate one from the **connector catalog**
(`/tools/catalog`): Generic REST, GitHub issue search, Slack webhook message,
OpenWeather, and a credential-free JSONPlaceholder demo. See
[Tools](./tools.md).

## 7. Chat and embed

- Chat in the built-in agent UI at `/agent/:agentId` — streamed replies with
  citations and visible tool calls.
- **Publish** the agent to mint its public token, configure allowed origins,
  and drop the generated `<script>` snippet on any site. See
  [Widget Embed](./widget-embed.md).

## Working outside Docker

Hot-reload development: databases in Docker (with published ports), apps on
the host.

```bash
docker run -d --name forge-dev-postgres -p 5432:5432 \
  -e POSTGRES_USER=forge -e POSTGRES_PASSWORD=forge -e POSTGRES_DB=forge_control \
  -v forge-dev-pgdata:/var/lib/postgresql/data \
  pgvector/pgvector:pg16
docker run -d --name forge-dev-redis -p 6379:6379 \
  -v forge-dev-redisdata:/data redis:7-alpine

pnpm install
pnpm --dir backend/libs/contracts build   # frontends import compiled contracts

set -a; source .env; set +a               # the backend reads process.env only
pnpm --dir backend start:api:dev          # and, in separate shells:
pnpm --dir backend start:worker:dev
pnpm --dir web dev                        # http://localhost:5173
pnpm --dir widget dev                     # http://localhost:5174
```

The `.env.example` defaults already point at `localhost:5432`/`localhost:6379`,
so the containers above work without URL changes. `source .env` (or an env
manager like direnv) is required in each backend shell — the backend does not
load `.env` itself.

The backend is a NestJS native monorepo — generate libs/apps with the Nest
CLI from inside `backend/`. See [CONTRIBUTING.md](../CONTRIBUTING.md).
