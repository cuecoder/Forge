# Agents

Agents are the heart of Forge: a system prompt + knowledge bases + tools +
model config, run through the **Vercel AI SDK v5** tool loop. This document
covers the agent factory, the chat stream, and the admin vs public surfaces.

> Lives in `@app/agent`. Wraps [`@app/llm`](./llm-providers.md),
> [`@app/rag`](./rag.md), and [`@app/tools`](./tools.md).

## What an agent is

Stored in the tenant DB (`agents` table, shapes in `@forge/contracts`):

| Field | Purpose |
|-------|---------|
| `systemPrompt` | the agent's instructions |
| `provider` / `model` | per-agent override; `null` means "use the platform default from LLM settings" |
| `retrievalEnabled` / `retrievalTopK` | whether the knowledge-base search tool is offered, and how many chunks it returns (default 6) |
| `maxToolSteps` | upper bound on tool-loop steps per turn (default 6) |
| knowledge bases | which KBs it can retrieve from (`agent_knowledge_bases` join) |
| tools | which API tools it can call (`agent_tools` join) |
| `status` | `draft` / `active` / `archived` |
| publishing | public token prefix + widget config once published |

## Why the AI SDK directly (no agent framework)

Forge originally planned to run agents through Mastra. That was dropped:
Mastra wraps the AI SDK, and Forge's requirements — **dynamic per-tenant
agents** built from per-tenant databases on every request, plus Forge's own
conversation/message persistence — left the wrapper with nothing to own.
`@app/agent` calls `streamText` itself; the AI SDK handles the tool-calling
loop. Everything model-facing is confined to `@app/agent`, so a future
runtime swap touches one lib.

The rule stands: **agents are built dynamically per request/job, never
statically registered** — a static registry fights multi-tenancy.

## The agent factory

```ts
AgentFactoryService.buildAgent({ db, agentRow, credentials, defaults, onRetrieval? })
```

It assembles a `BuiltAgent { model, provider, modelId, system, tools }`:

- **model** — resolved by `@app/llm`'s `ProviderRegistryService` from the
  agent's provider/model config, falling back to the platform defaults.
  `credentials` are the decrypted per-provider API keys from the control DB
  (they take precedence over env vars).
- **system** — the agent's system prompt.
- **tools** — the agent's *enabled* API-tool rows, compiled by `@app/tools`
  into AI SDK tools. Secret decryption is lazy: credentials stay encrypted
  until the model actually calls the tool.
- **retrieval** — when `retrievalEnabled` and at least one knowledge base is
  attached, a built-in `search_knowledge_base` tool is added. It embeds the
  query (using the first attached KB's embedding config), runs a cosine KNN
  search across **all** attached KBs via `@app/rag`, and reports citations
  through the `onRetrieval` callback so the chat stream can emit
  `rag_sources` events while the model is still generating.

Tenant isolation flows through the `db` handle: the caller resolves the
tenant Drizzle client (JWT `tid` claim, public token, or job payload) and
passes it in — every tool execution and retrieval hits the correct tenant DB.

## The chat loop

```
user message
   │
   ▼
resolve tenant + agent ──▶ buildAgent(...)
   │
   ▼
streamText({ model, system, messages, tools,
             stopWhen: stepCountIs(agent.maxToolSteps) })
   │   AI SDK loop: model streams text / calls tools
   │   (search_knowledge_base + API tools), results feed back,
   │   repeat until the model stops or maxToolSteps is reached
   ▼
fullStream parts ──▶ SSE events ──▶ client
```

`ChatStreamService.stream(...)` runs one turn end to end:

1. Resolves or creates the conversation (title = first user message,
   truncated) and inserts the user message.
2. Replays the last 30 messages as plain-text history.
3. Emits SSE events per the frozen wire protocol — see the
   [SSE chat protocol table](./architecture.md#sse-chat-protocol).
4. Persists the assistant message with tool calls/results (truncated to a
   bounded preview), citations, token usage, model id, finish reason, and
   latency — including **partial turns** on abort or error.
5. Updates conversation counters, agent run stats, and per-day
   `usage_daily` aggregates (tokens, messages, tool calls, retrievals).

## Public vs admin chat

- **Admin** — `POST /api/v1/chat` (JWT). Full tool visibility: the stream
  includes `tool_call_start` / `tool_call_result` events.
- **Public widget** — `POST /api/v1/public/chat`, addressed by a scoped
  `pub_` token per agent, rate-limited and origin-checked. Tool events are
  **redacted** (`redactToolEvents`): widget clients never see tool names,
  arguments, or results; `rag_sources` citations still stream because they
  are part of the widget UX. Full tool data is still persisted server-side.
  See [Widget Embed](./widget-embed.md).

## Publishing an agent

`POST /agents/:id/publish` mints the public token (returned exactly once;
only its sha256 hash is stored), `POST /agents/:id/rotate-token` replaces it,
`DELETE /agents/:id/publish` revokes it, and `PATCH /agents/:id/widget`
updates the widget config (`enabled`, `allowedOrigins`, theme,
`rateLimitPerMinute`).
