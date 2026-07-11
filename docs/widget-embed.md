# Widget Embed

Ship your agent as a chat bubble on any website with a single `<script>` tag.

> The widget is a separate tiny Vite + Preact app (`widget/`) that builds to
> one JS file (`dist/widget.js`, ~11 KB gzipped; a 50 KB budget is enforced
> by `widget/scripts/check-size.mjs`). It talks to the public API surface.
> See [Agents](./agents.md).

## How it works

```
host website
   │  <script src=".../widget.js" data-agent-token="pub_..."></script>
   ▼
widget boots ──▶ GET /api/v1/public/widget/config   (by public token)
   │
   ▼
render chat bubble in a shadow DOM (isolated styles)
   │  user message
   ▼
POST /api/v1/public/chat ──▶ streamed reply (SSE, [DONE]-terminated)
```

- **Isolated styles** — the widget renders inside a shadow DOM, so it never
  leaks CSS onto, or inherits CSS from, the host page.
- **Single bundle** — one `<script>`; no build step on the host. The API base
  is derived from the script's own `src` origin, so the widget always talks
  to the host that served it.
- **Silent no-op** — boot is wrapped in try/catch; a missing token, a fetch
  failure, or any error means the widget simply does not appear. It must
  never break the host page.

## Embed snippet

Generate the snippet from the admin console (agent → publish → embed):

```html
<script
  src="https://your-forge-host/widget.js"
  data-agent-token="pub_xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx"
  data-position="bottom-right"
  data-accent="#6366F1"
  data-title="Support"
  defer
></script>
```

| Attribute | Required | Purpose |
|-----------|----------|---------|
| `data-agent-token` | yes | scoped `pub_` public token identifying the agent (no token → widget silently does nothing) |
| `data-position` | no | `bottom-right` (default) or `bottom-left` |
| `data-accent` | no | accent/brand color (hex) |
| `data-title` | no | panel title text |

Server-side widget config (set per agent in the admin console) provides the
rest: welcome message, input placeholder, primary color, position — script
attributes take precedence where both exist.

## Security

- **Scoped token** — the `pub_` token authorizes only the widget config and
  chat for that one agent. The full token is shown once at publish; only its
  sha256 hash is stored. It can be rotated or revoked at any time
  (`POST /agents/:id/rotate-token`, `DELETE /agents/:id/publish`).
- **Per-agent allowed origins** — when the widget config lists
  `allowedOrigins`, browser requests from any other origin are rejected
  (403) by the public token guard, and CORS response headers only reflect
  vetted origins. Requests without an `Origin` header (curl, server-to-
  server) pass this check — CORS is a browser protection, not a secret.
- **Rate limits** — public chat is limited per token (widget config
  `rateLimitPerMinute`, default 20, range 1–600) and per client IP (60/min),
  Redis-backed.
- **Tool redaction** — widget clients never receive tool names, arguments,
  or results on the stream; citations (`rag_sources`) still stream. Tool
  secrets and tenant data stay server-side (see [Tools](./tools.md)).
- Widget conversations can only be resumed by the same agent's token and only
  if they were started from the widget — admin conversations answer 404.

## Serving `widget.js`

The production `web` image (nginx) serves the built bundle at `/widget.js`
with `Access-Control-Allow-Origin: *`, next to the admin SPA and the `/api/`
proxy — so a default deployment needs no extra hosting for the widget.

## Local development

In dev, the widget runs at `http://localhost:5174` with HMR; its
`index.html` harness injects `window.__forgeWidgetConfig` (token + API base)
since module scripts have no `document.currentScript`. To test a real embed,
point a throwaway HTML page's `<script src>` at a built `widget.js` and use a
dev agent's public token.

## The built-in agent UI

If you don't need to embed on a third-party site, the admin console (`web/`)
includes a full agent chat UI at `/agent/:agentId` for the same agents — with
visible tool calls and citations.
