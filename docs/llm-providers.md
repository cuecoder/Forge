# LLM Providers

Forge is provider-agnostic. Chat and embeddings go through `@app/llm`, a thin
registry over the **Vercel AI SDK v5** provider packages, with Claude as the
default.

> Lives in `@app/llm`. `@app/agent` consumes the resolved model handles and
> owns the tool-calling loop; `@app/llm` owns provider + credential
> resolution. See [Agents](./agents.md).

## Interfaces

```ts
type ChatProviderId = 'anthropic' | 'openai' | 'ollama' | 'fake';
type EmbeddingProviderId = 'openai' | 'ollama' | 'fake';

interface ResolvedChatModel {
  provider: ChatProviderId;
  modelId: string;
  model: LanguageModel;        // AI SDK language model instance
}

interface EmbeddingClient {
  provider: EmbeddingProviderId;
  modelId: string;
  dim: number;
  embed(texts: string[]): Promise<number[][]>;  // order-preserving, batched
}
```

`ProviderRegistryService.resolveChatModel(...)` / `resolveEmbedding(...)`
apply per-call overrides (provider, model, credentials, embedding dim) over
the environment defaults. Adapters are cached by provider + base URL + hashed
API key.

## Built-in providers

| Provider | Chat | Embeddings | Default models | Notes |
|----------|------|------------|----------------|-------|
| **Anthropic** | Yes | — | `claude-opus-4-8` | **Default chat provider.** |
| **OpenAI** | Yes | Yes | `gpt-4o` / `text-embedding-3-small` | |
| **Ollama** | Yes | Yes | `llama3.1` / `nomic-embed-text` | OpenAI-compatible endpoint; local, no paid key. Default base URL `http://localhost:11434`. |
| **Fake** | Yes | Yes | `fake-chat` / `fake-embedding` | Deterministic and network-free — built for CI and offline e2e. Automatically forced when `NODE_ENV=test`. |

> Anthropic has no embedding model. You can use Claude for chat and another
> provider for embeddings (the default setup).

## Configuration

Environment defaults (full variable table in
[Self-Hosting](./self-hosting.md)):

```dotenv
LLM_DEFAULT_PROVIDER=anthropic     # anthropic | openai | ollama | fake
LLM_DEFAULT_CHAT_MODEL=claude-opus-4-8
EMBEDDING_PROVIDER=openai          # openai | ollama | fake
EMBEDDING_MODEL=text-embedding-3-small
EMBEDDING_DIM=1536
ANTHROPIC_API_KEY=sk-ant-...
OPENAI_API_KEY=sk-...
OLLAMA_BASE_URL=http://host.docker.internal:11434
```

Selection is config-driven at two levels:

- **Platform defaults** — env values, overridable at runtime from the admin
  settings UI (`/settings/providers`, `PUT /api/v1/settings/llm`): default
  chat provider/model, embedding provider/model, and per-provider API keys /
  base URLs.
- **Per-agent** — an agent can override `provider` and `model` in its config.
  An agent with an explicit provider but no model falls back to that
  provider's default model.

### Credentials

API keys saved in the settings UI are stored **encrypted (AES-256-GCM) in the
control DB** (`llm_provider_configs`) and are never returned by the API (only
a masked form like `••••4f2a`). At chat time, decrypted control-DB keys take
precedence over environment variables. `POST /api/v1/settings/llm/test` fires
a minimal request at a provider to verify a stored key.

The admin settings surface exposes `anthropic` / `openai` / `ollama`; the
`fake` provider is selected via env (`LLM_DEFAULT_PROVIDER=fake`,
`EMBEDDING_PROVIDER=fake`) and is intended for tests, CI, and keyless demos —
not production.

## Choosing a setup

| Goal | Suggested config |
|------|------------------|
| Best quality, hosted | Anthropic (Claude) for chat + OpenAI for embeddings |
| Fully local / no paid keys | Ollama for both chat and embeddings |
| Existing OpenAI stack | OpenAI for chat + embeddings |
| CI / offline e2e | `fake` for both (deterministic, no network) |

## Adding a provider

Add an adapter in `backend/libs/llm/src/adapters/` (wrapping an AI SDK
provider package or any OpenAI-compatible endpoint), register it in
`ProviderRegistryService`, extend the provider id unions, and expose its
config in env + the settings UI/contracts.
