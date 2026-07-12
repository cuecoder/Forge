import { createOpenAICompatible } from '@ai-sdk/openai-compatible';
import type { LanguageModel } from 'ai';
import type { EmbeddingClient } from '../interfaces';
import { createEmbedManyClient } from './embedding.util';

export const OLLAMA_DEFAULT_CHAT_MODEL = 'llama3.1';
export const OLLAMA_DEFAULT_EMBEDDING_MODEL = 'nomic-embed-text';
export const OLLAMA_DEFAULT_BASE_URL = 'http://localhost:11434';
export const OLLAMA_EMBEDDING_BATCH_SIZE = 64;

export interface OllamaAdapterOptions {
  /** Ollama server root, without the `/v1` suffix. */
  baseUrl: string;
  apiKey?: string;
}

export interface OllamaAdapter {
  languageModel(modelId: string): LanguageModel;
  embeddingClient(modelId: string, dimHint: number): EmbeddingClient;
}

/**
 * Wraps Ollama's OpenAI-compatible endpoint (`<baseUrl>/v1`) behind the
 * shared adapter shape. Ollama needs no API key by default.
 */
export function createOllamaAdapter(
  options: OllamaAdapterOptions,
): OllamaAdapter {
  const provider = createOpenAICompatible({
    name: 'ollama',
    baseURL: `${options.baseUrl.replace(/\/+$/, '')}/v1`,
    ...(options.apiKey ? { apiKey: options.apiKey } : {}),
  });
  return {
    languageModel: (modelId) => provider.languageModel(modelId),
    embeddingClient: (modelId, dimHint) =>
      createEmbedManyClient({
        provider: 'ollama',
        modelId,
        model: provider.textEmbeddingModel(modelId),
        batchSize: OLLAMA_EMBEDDING_BATCH_SIZE,
        // Local model dimensions vary; probed from the first embed result.
        dim: dimHint,
      }),
  };
}
