import { createOpenAI } from '@ai-sdk/openai';
import type { LanguageModel } from 'ai';
import type { EmbeddingClient } from '../interfaces';
import { createEmbedManyClient } from './embedding.util';

export const OPENAI_DEFAULT_CHAT_MODEL = 'gpt-4o';
export const OPENAI_DEFAULT_EMBEDDING_MODEL = 'text-embedding-3-small';
export const OPENAI_EMBEDDING_BATCH_SIZE = 64;

/** Known output dimensions per OpenAI embedding model. */
export const OPENAI_EMBEDDING_DIMS: Record<string, number> = {
  'text-embedding-3-small': 1536,
  'text-embedding-3-large': 3072,
  'text-embedding-ada-002': 1536,
};

export interface OpenAiAdapterOptions {
  apiKey: string;
  baseUrl?: string;
}

export interface OpenAiAdapter {
  languageModel(modelId: string): LanguageModel;
  embeddingClient(modelId: string, dimHint: number): EmbeddingClient;
}

/** Wraps the OpenAI AI SDK provider behind the shared adapter shape. */
export function createOpenAiAdapter(
  options: OpenAiAdapterOptions,
): OpenAiAdapter {
  const provider = createOpenAI({
    apiKey: options.apiKey,
    ...(options.baseUrl ? { baseURL: options.baseUrl } : {}),
  });
  return {
    languageModel: (modelId) => provider.chat(modelId),
    embeddingClient: (modelId, dimHint) =>
      createEmbedManyClient({
        provider: 'openai',
        modelId,
        model: provider.textEmbeddingModel(modelId),
        batchSize: OPENAI_EMBEDDING_BATCH_SIZE,
        // Known models resolve immediately; unknown ones are probed from the
        // first embed result.
        dim: OPENAI_EMBEDDING_DIMS[modelId] ?? dimHint,
      }),
  };
}
