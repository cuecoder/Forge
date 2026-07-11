/**
 * Structural embedding provider contract. The caller injects an
 * implementation (typically backed by the LLM layer) so this library
 * stays decoupled from any specific provider.
 */
export interface Embedder {
  embed(texts: string[]): Promise<number[][]>;
  /** Output vector dimensionality. */
  dim: number;
}

/** Formats a vector as a pgvector literal, e.g. `[0.1,0.2,0.3]`. */
export function toVectorLiteral(vector: number[]): string {
  return `[${vector.join(',')}]`;
}
