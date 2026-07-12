import type { LanguageModel } from 'ai';

/** Chat-capable providers. `fake` is deterministic and network-free. */
export type ChatProviderId = 'anthropic' | 'openai' | 'ollama' | 'fake';

/** Embedding-capable providers. `fake` is deterministic and network-free. */
export type EmbeddingProviderId = 'openai' | 'ollama' | 'fake';

/** A chat model resolved to a concrete AI SDK language model instance. */
export interface ResolvedChatModel {
  provider: ChatProviderId;
  modelId: string;
  model: LanguageModel;
}

/**
 * Order-preserving embedding client. `embed` batches internally, so callers
 * may pass arbitrarily many texts; the returned array lines up index-by-index
 * with the input. `dim` starts from the best known value for the model and is
 * corrected from the first real result when the model dimension is unknown.
 */
export interface EmbeddingClient {
  provider: EmbeddingProviderId;
  modelId: string;
  dim: number;
  embed(texts: string[]): Promise<number[][]>;
}

/** Per-provider connection overrides (decrypted tenant settings, etc.). */
export interface ProviderCredentials {
  apiKey?: string;
  baseUrl?: string;
}

/**
 * Resolution overrides. `credentials` take precedence over environment
 * variables — the settings module passes decrypted control-DB keys here.
 */
export interface LlmResolutionOptions {
  provider?: string | null;
  model?: string | null;
  credentials?: Partial<Record<string, ProviderCredentials>>;
}

/** Embedding resolution additionally accepts a dimension override. */
export interface EmbeddingResolutionOptions extends LlmResolutionOptions {
  dim?: number | null;
}

/**
 * Thrown when a provider is selected but its API key is missing from both
 * the supplied credentials and the environment.
 */
export class LlmProviderNotConfiguredError extends Error {
  readonly code = 'LLM_PROVIDER_NOT_CONFIGURED';

  constructor(provider: string, envVar: string) {
    super(
      `LLM provider "${provider}" is not configured: set ${envVar} or save an API key for it in settings`,
    );
    this.name = 'LlmProviderNotConfiguredError';
  }
}
