# Getting Started

This guide gets Forge running locally and walks through building your first
agent.

## Prerequisites

- **Docker** + **Docker Compose** — runs the whole stack.
- **Node 22+** and **pnpm** — required for the dev overlay (it bind-mounts
  the repo and runs from your host `node_modules`) and for tests/tooling.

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

**Dev overlay (HMR, published DB ports):**

```bash
pnpm install    # host dependencies — the overlay bind-mounts the repo
docker compose -f docker-compose.yml -f docker-compose.dev.yml up
```

| Service | Purpose | URL/Port |
|---------|---------|----------|
| `postgres` | Control DB + tenant DBs (pgvector) | `localhost:5432` |
| `redis` | BullMQ queues + rate limiting | `localhost:6379` |
| `api` | NestJS API (REST + SSE chat), watch mode | `localhost:3000` |
| `worker` | Background jobs (provision, ingest, crawl, embed), watch mode | — |
| `web` | Admin console (Vite HMR) | `http://localhost:5173` |
| `widget` | Widget dev server (Vite HMR) | `http://localhost:5174` |

**Prod-style (built images, no HMR):**

```bash
docker compose up --build
```

Builds the images under `docker/` and serves the admin console + `widget.js`
via nginx at `http://localhost:8080` (API proxied under `/api/`). Postgres and
Redis ports are not published in this mode.

## 3. First-run setup

Open the admin console and go to **`/register`** (dev:
`http://localhost:5173/register`). The setup wizard — only reachable while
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

Run Postgres + Redis from compose, everything else on the host:

```bash
docker compose -f docker-compose.yml -f docker-compose.dev.yml up postgres redis
pnpm install
pnpm --dir backend/libs/contracts build   # frontends import compiled contracts
pnpm --dir backend start:api:dev          # and, in another shell:
pnpm --dir backend start:worker:dev
pnpm --dir web dev
pnpm --dir widget dev
```

The backend is a NestJS native monorepo — generate libs/apps with the Nest
CLI from inside `backend/`. See [CONTRIBUTING.md](../CONTRIBUTING.md).
