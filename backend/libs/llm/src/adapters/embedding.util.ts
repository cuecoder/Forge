import { embedMany } from 'ai';
import type { EmbeddingModel } from 'ai';
import type { EmbeddingClient, EmbeddingProviderId } from '../interfaces';

export interface EmbedManyClientOptions {
  provider: EmbeddingProviderId;
  modelId: string;
  model: EmbeddingModel<string>;
  /** Maximum texts sent per underlying API call. */
  batchSize: number;
  /**
   * Best known dimension for the model. Used as-is when `known` is true;
   * otherwise treated as a hint and corrected from the first real result.
   */
  dim: number;
}

/**
 * Builds an order-preserving {@link EmbeddingClient} on top of the AI SDK
 * `embedMany` call, chunking the input into fixed-size batches.
 */
export function createEmbedManyClient(
  options: EmbedManyClientOptions,
): EmbeddingClient {
  const client: EmbeddingClient = {
    provider: options.provider,
    modelId: options.modelId,
    dim: options.dim,
    async embed(texts: string[]): Promise<number[][]> {
      if (texts.length === 0) {
        return [];
      }
      const results: number[][] = [];
      for (let i = 0; i < texts.length; i += options.batchSize) {
        const batch = texts.slice(i, i + options.batchSize);
        const { embeddings } = await embedMany({
          model: options.model,
          values: batch,
        });
        results.push(...embeddings);
      }
      // Probe: trust the provider's actual output dimension over the hint.
      if (results.length > 0 && results[0].length !== client.dim) {
        client.dim = results[0].length;
      }
      return results;
    },
  };
  return client;
}
