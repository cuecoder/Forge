import { createAnthropic } from '@ai-sdk/anthropic';
import type { LanguageModel } from 'ai';

export const ANTHROPIC_DEFAULT_CHAT_MODEL = 'claude-opus-4-8';

export interface AnthropicAdapterOptions {
  apiKey: string;
  baseUrl?: string;
}

export interface AnthropicAdapter {
  languageModel(modelId: string): LanguageModel;
}

/** Wraps the Anthropic AI SDK provider behind the shared adapter shape. */
export function createAnthropicAdapter(
  options: AnthropicAdapterOptions,
): AnthropicAdapter {
  const provider = createAnthropic({
    apiKey: options.apiKey,
    ...(options.baseUrl ? { baseURL: options.baseUrl } : {}),
  });
  return {
    languageModel: (modelId) => provider.languageModel(modelId),
  };
}
