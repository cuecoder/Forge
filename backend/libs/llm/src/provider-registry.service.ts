import { Injectable } from '@nestjs/common';
import { EnvService, sha256Hex } from '@app/common';
import type { AppEnv } from '@app/common';
import {
  ANTHROPIC_DEFAULT_CHAT_MODEL,
  createAnthropicAdapter,
} from './adapters/anthropic.adapter';
import {
  createFakeAdapter,
  FAKE_DEFAULT_CHAT_MODEL,
  FAKE_DEFAULT_EMBEDDING_MODEL,
} from './adapters/fake.adapter';
import {
  createOllamaAdapter,
  OLLAMA_DEFAULT_BASE_URL,
  OLLAMA_DEFAULT_CHAT_MODEL,
  OLLAMA_DEFAULT_EMBEDDING_MODEL,
} from './adapters/ollama.adapter';
import {
  createOpenAiAdapter,
  OPENAI_DEFAULT_CHAT_MODEL,
  OPENAI_DEFAULT_EMBEDDING_MODEL,
} from './adapters/openai.adapter';
import {
  ChatProviderId,
  EmbeddingClient,
  EmbeddingProviderId,
  EmbeddingResolutionOptions,
  LlmProviderNotConfiguredError,
  LlmResolutionOptions,
  ProviderCredentials,
  ResolvedChatModel,
} from './interfaces';

const CHAT_PROVIDERS: readonly ChatProviderId[] = [
  'anthropic',
  'openai',
  'ollama',
  'fake',
];
const EMBEDDING_PROVIDERS: readonly EmbeddingProviderId[] = [
  'openai',
  'ollama',
  'fake',
];

const DEFAULT_CHAT_MODELS: Record<ChatProviderId, string> = {
  anthropic: ANTHROPIC_DEFAULT_CHAT_MODEL,
  openai: OPENAI_DEFAULT_CHAT_MODEL,
  ollama: OLLAMA_DEFAULT_CHAT_MODEL,
  fake: FAKE_DEFAULT_CHAT_MODEL,
};

const DEFAULT_EMBEDDING_MODELS: Record<EmbeddingProviderId, string> = {
  openai: OPENAI_DEFAULT_EMBEDDING_MODEL,
  ollama: OLLAMA_DEFAULT_EMBEDDING_MODEL,
  fake: FAKE_DEFAULT_EMBEDDING_MODEL,
};

/**
 * Resolves chat models and embedding clients from environment defaults plus
 * optional per-call overrides (tenant settings pass decrypted credentials
 * which take precedence over env vars). Provider adapters are cached by
 * provider + base URL + hashed API key; embedding clients additionally by
 * model, so probed dimensions persist across calls.
 */
@Injectable()
export class ProviderRegistryService {
  private readonly adapterCache = new Map<string, unknown>();
  private readonly embeddingCache = new Map<string, EmbeddingClient>();

  constructor(private readonly envService: EnvService) {}

  resolveChatModel(opts?: LlmResolutionOptions): ResolvedChatModel {
    const env = this.envService.env;
    const provider = resolveProviderId(
      opts?.provider,
      env.NODE_ENV === 'test' ? 'fake' : env.LLM_DEFAULT_PROVIDER,
      CHAT_PROVIDERS,
    );
    const modelId =
      firstNonEmpty(opts?.model) ??
      (provider === env.LLM_DEFAULT_PROVIDER
        ? env.LLM_DEFAULT_CHAT_MODEL
        : DEFAULT_CHAT_MODELS[provider]);
    const credentials = opts?.credentials?.[provider];

    switch (provider) {
      case 'anthropic': {
        const { adapter } = this.anthropicAdapter(credentials, env);
        return { provider, modelId, model: adapter.languageModel(modelId) };
      }
      case 'openai': {
        const { adapter } = this.openAiAdapter(credentials, env);
        return { provider, modelId, model: adapter.languageModel(modelId) };
      }
      case 'ollama': {
        const { adapter } = this.ollamaAdapter(credentials, env);
        return { provider, modelId, model: adapter.languageModel(modelId) };
      }
      case 'fake': {
        const { adapter } = this.fakeAdapter();
        return { provider, modelId, model: adapter.languageModel(modelId) };
      }
    }
  }

  resolveEmbedding(opts?: EmbeddingResolutionOptions): EmbeddingClient {
    const env = this.envService.env;
    const provider = resolveProviderId(
      opts?.provider,
      env.NODE_ENV === 'test' ? 'fake' : env.EMBEDDING_PROVIDER,
      EMBEDDING_PROVIDERS,
    );
    const modelId =
      firstNonEmpty(opts?.model) ??
      (provider === env.EMBEDDING_PROVIDER
        ? env.EMBEDDING_MODEL
        : DEFAULT_EMBEDDING_MODELS[provider]);
    const dim = opts?.dim ?? env.EMBEDDING_DIM;
    const credentials = opts?.credentials?.[provider];

    switch (provider) {
      case 'openai': {
        const { adapter, key } = this.openAiAdapter(credentials, env);
        return this.cachedEmbeddingClient(`${key}:${modelId}:${dim}`, () =>
          adapter.embeddingClient(modelId, dim),
        );
      }
      case 'ollama': {
        const { adapter, key } = this.ollamaAdapter(credentials, env);
        return this.cachedEmbeddingClient(`${key}:${modelId}:${dim}`, () =>
          adapter.embeddingClient(modelId, dim),
        );
      }
      case 'fake': {
        const { adapter, key } = this.fakeAdapter();
        return this.cachedEmbeddingClient(`${key}:${modelId}:${dim}`, () =>
          adapter.embeddingClient(modelId, dim),
        );
      }
    }
  }

  private anthropicAdapter(
    credentials: ProviderCredentials | undefined,
    env: AppEnv,
  ) {
    const apiKey = firstNonEmpty(credentials?.apiKey) ?? env.ANTHROPIC_API_KEY;
    if (!apiKey) {
      throw new LlmProviderNotConfiguredError('anthropic', 'ANTHROPIC_API_KEY');
    }
    const baseUrl = firstNonEmpty(credentials?.baseUrl);
    const key = adapterCacheKey('anthropic', baseUrl, apiKey);
    return {
      key,
      adapter: this.cachedAdapter(key, () =>
        createAnthropicAdapter({ apiKey, baseUrl }),
      ),
    };
  }

  private openAiAdapter(
    credentials: ProviderCredentials | undefined,
    env: AppEnv,
  ) {
    const apiKey = firstNonEmpty(credentials?.apiKey) ?? env.OPENAI_API_KEY;
    if (!apiKey) {
      throw new LlmProviderNotConfiguredError('openai', 'OPENAI_API_KEY');
    }
    const baseUrl = firstNonEmpty(credentials?.baseUrl);
    const key = adapterCacheKey('openai', baseUrl, apiKey);
    return {
      key,
      adapter: this.cachedAdapter(key, () =>
        createOpenAiAdapter({ apiKey, baseUrl }),
      ),
    };
  }

  private ollamaAdapter(
    credentials: ProviderCredentials | undefined,
    env: AppEnv,
  ) {
    const baseUrl =
      firstNonEmpty(credentials?.baseUrl) ??
      firstNonEmpty(env.OLLAMA_BASE_URL) ??
      OLLAMA_DEFAULT_BASE_URL;
    const apiKey = firstNonEmpty(credentials?.apiKey);
    const key = adapterCacheKey('ollama', baseUrl, apiKey);
    return {
      key,
      adapter: this.cachedAdapter(key, () =>
        createOllamaAdapter({ baseUrl, apiKey }),
      ),
    };
  }

  private fakeAdapter() {
    const key = adapterCacheKey('fake', undefined, undefined);
    return { key, adapter: this.cachedAdapter(key, createFakeAdapter) };
  }

  private cachedAdapter<T>(key: string, create: () => T): T {
    const existing = this.adapterCache.get(key);
    if (existing !== undefined) {
      return existing as T;
    }
    const created = create();
    this.adapterCache.set(key, created);
    return created;
  }

  private cachedEmbeddingClient(
    key: string,
    create: () => EmbeddingClient,
  ): EmbeddingClient {
    const existing = this.embeddingCache.get(key);
    if (existing) {
      return existing;
    }
    const created = create();
    this.embeddingCache.set(key, created);
    return created;
  }
}

function firstNonEmpty(value: string | null | undefined): string | undefined {
  if (typeof value !== 'string') {
    return undefined;
  }
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : undefined;
}

function resolveProviderId<T extends string>(
  requested: string | null | undefined,
  fallback: T,
  allowed: readonly T[],
): T {
  const candidate = firstNonEmpty(requested) ?? fallback;
  if (!allowed.includes(candidate as T)) {
    throw new Error(
      `Unknown LLM provider "${candidate}"; expected one of: ${allowed.join(', ')}`,
    );
  }
  return candidate as T;
}

function adapterCacheKey(
  provider: string,
  baseUrl: string | undefined,
  apiKey: string | undefined,
): string {
  return `${provider}:${baseUrl ?? ''}:${sha256Hex(apiKey ?? '')}`;
}
