import { Injectable } from '@nestjs/common';
import { sql } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';

import { toVectorLiteral, type Embedder } from './embedder.interface';

export interface EmbedPendingChunksParams {
  db: NodePgDatabase<Record<string, unknown>>;
  documentId: string;
  embedder: Embedder;
  /** Number of chunks embedded per provider round-trip. Default 64. */
  batchSize?: number;
}

export interface EmbedPendingChunksResult {
  embedded: number;
}

type PendingChunkRow = {
  id: string;
  content: string;
};

@Injectable()
export class EmbeddingService {
  /**
   * Embeds every chunk of a document that does not yet have an embedding,
   * batching provider calls and persisting vectors one row at a time.
   */
  async embedPendingChunks(
    params: EmbedPendingChunksParams,
  ): Promise<EmbedPendingChunksResult> {
    const { db, documentId, embedder } = params;
    const batchSize = params.batchSize ?? 64;
    let embedded = 0;

    for (;;) {
      const result = await db.execute<PendingChunkRow>(sql`
        SELECT id, content
        FROM chunks
        WHERE document_id = ${documentId} AND embedding IS NULL
        ORDER BY chunk_index
        LIMIT ${batchSize}
      `);
      const rows = result.rows;
      if (rows.length === 0) {
        break;
      }

      const vectors = await embedder.embed(rows.map((row) => row.content));
      if (vectors.length !== rows.length) {
        throw new Error(
          `Embedder returned ${vectors.length} vectors for ${rows.length} inputs`,
        );
      }

      for (let i = 0; i < rows.length; i += 1) {
        const literal = toVectorLiteral(vectors[i]);
        await db.execute(sql`
          UPDATE chunks
          SET embedding = ${literal}::vector
          WHERE id = ${rows[i].id}
        `);
      }
      embedded += rows.length;

      if (rows.length < batchSize) {
        break;
      }
    }

    return { embedded };
  }
}
