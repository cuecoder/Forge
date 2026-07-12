# Tools

Forge turns any REST API into a tool an agent can call — no code required.
Define the request, the inputs, and how to read the response; the agent does
the rest.

> Lives in `@app/tools`. Tools are stored per-tenant and compiled into
> AI SDK tools at agent-build time. See [Agents](./agents.md).

## What a tool is

A tool is an **HTTP request template** stored in the tenant DB (`tools`
table; shapes in `@forge/contracts`):

| Field | Purpose |
|-------|---------|
| `name` / `displayName` / `description` | `name` (snake_case) is the identifier exposed to the model |
| `method` | GET / POST / PUT / PATCH / DELETE |
| `urlTemplate` | endpoint; `{placeholders}` are filled from inputs (URI-encoded) |
| `headers` / `queryParams` | static or templated name/value pairs |
| `bodyTemplate` | optional templated request body |
| `auth` | `none` / `api_key` (header or query, named) / `bearer` / `basic` — **no OAuth2 flow** |
| `inputFields` | typed inputs (`string` / `number` / `boolean` / `enum`) the LLM must satisfy |
| `responseMapping` | subset-JSONPath applied to the response body, e.g. `$.data.items` |
| `timeoutMs` | per-call timeout (default 10000, max 120000) |
| `enabled` | disabled tools are never offered to the model |

Two placeholder syntaxes coexist in templates:

- `{name}` — filled from the model's arguments (validated against
  `inputFields`).
- `{{secret:key}}` — filled from decrypted tenant secrets at execute time;
  usable in URL, header values, and body (e.g. a Slack webhook URL that *is*
  the credential).

## How a tool runs

`ToolCompilerService.compile({ tool, getSecrets })` turns a stored definition
into an AI SDK tool: a zod input schema derived from `inputFields`, plus an
`execute()` that renders the template and performs the call.

```
LLM decides to call tool
   │  args (validated against the zod input schema)
   ▼
execute(args)
   │  render {placeholders}; decrypt + inject {{secret:...}} and auth
   ▼
SSRF-guarded HTTP call ──▶ apply responseMapping ──▶ result back to the model
```

- **Validation** — arguments are validated with zod before the call.
- **Secrets** — credential values are stored **encrypted** in the tenant DB
  (`tool_secrets`, written via `PUT /tools/:id/secrets`, never returned by the
  API) and decrypted lazily, only when the model actually calls the tool.
  They are never exposed to the LLM; test responses mask them in the echoed
  request headers.
- **Egress guard** — the executor refuses non-http(s) URLs and any host that
  resolves to private/loopback/link-local ranges, re-validates every redirect
  hop, and pins connections to the validated addresses (DNS-rebinding safe).
  Hostnames in `TOOL_EGRESS_ALLOWLIST` (exact or subdomain match) skip the IP
  checks. Response bodies are size-capped.
- **Scoping** — only the enabled tools attached to the agent (`agent_tools`)
  are compiled and offered to the model.
- **Output bounds** — tool results streamed/persisted by chat are truncated
  to a bounded preview (4 KB JSON) so a huge response cannot flood the
  conversation.

## Connector catalog

Pre-built connector **templates** ship with Forge (`GET /connectors`,
instantiate with `POST /connectors/:slug/instantiate`). Instantiated
connectors become normal tool rows in the tenant DB, with the user's secret
values stored encrypted alongside.

| Slug | What it does | Required secrets |
|------|--------------|------------------|
| `generic-rest` | Blank canvas for any REST endpoint | — |
| `github-search-issues` | Search GitHub issues/PRs | `token` (PAT, bearer) |
| `slack-post-message` | Post to Slack via incoming webhook | `webhook_url` (the URL is the credential) |
| `openweather-current` | Current weather for a city | `api_key` (query param) |
| `jsonplaceholder-todos` | Sample todo lookup — credential-free, for demos/testing | — |

## Testing a tool

`POST /tools/:id/test` executes the tool once with supplied args and returns
the upstream status, duration, the outgoing request (secrets masked), the raw
body, and the mapped result — so you can debug the template and mapping
before attaching the tool to an agent.

## Example

A GitHub issue search (as instantiated from the catalog):

```jsonc
{
  "name": "github_search_issues",
  "method": "GET",
  "urlTemplate": "https://api.github.com/search/issues",
  "queryParams": [{ "name": "q", "value": "{query}" }],
  "headers": [{ "name": "Accept", "value": "application/vnd.github+json" }],
  "auth": { "type": "bearer" },              // token from tool_secrets
  "inputFields": [
    { "name": "query", "type": "string", "required": true,
      "description": "GitHub issue search query" }
  ],
  "responseMapping": "$.items",
  "timeoutMs": 10000
}
```

The agent, when asked about open bugs, calls `github_search_issues` with a
`query`; Forge injects the bearer token, runs the guarded request, maps
`$.items`, and feeds the result back into the conversation.

## Security notes

- No OAuth2 flow → no token dance to manage.
- Secrets encrypted at rest (AES-256-GCM), decrypted only at execute time.
- SSRF protection is on by default; use `TOOL_EGRESS_ALLOWLIST` deliberately
  and sparingly.
