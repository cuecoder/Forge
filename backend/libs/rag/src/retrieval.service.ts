import { Injectable } from '@nestjs/common';
import { sql } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';

import { toVectorLiteral, type Embedder } from './embedder.interface';

export interface SearchParams {
  db: NodePgDatabase<Record<string, unknown>>;
  embedder: Embedder;
  query: string;
  knowledgeBaseIds: string[];
  /** Maximum number of chunks to return. Default 6. */
  topK?: number;
}

export interface RetrievedChunk {
  chunkId: string;
  documentId: string;
  documentTitle: string;
  content: string;
  /** Cosine similarity in [0, 1]-ish range (1 - cosine distance). */
  score: number;
  metadata: Record<string, unknown> | null;
}

type SearchRow = {
  id: string;
  document_id: string;
  title: string;
  content: string;
  metadata: Record<string, unknown> | null;
  score: number | string;
};

@Injectable()
export class RetrievalService {
  /** Vector similarity search across the given knowledge bases. */
  async search(params: SearchParams): Promise<RetrievedChunk[]> {
    const { db, embedder, query, knowledgeBaseIds } = params;
    const topK = params.topK ?? 6;

    if (knowledgeBaseIds.length === 0) {
      return [];
    }

    const [queryVector] = await embedder.embed([query]);
    const literal = toVectorLiteral(queryVector);
    const idParams = sql.join(
      knowledgeBaseIds.map((id) => sql`${id}`),
      sql`, `,
    );

    const result = await db.execute<SearchRow>(sql`
      SELECT
        c.id,
        c.document_id,
        d.title,
        c.content,
        c.metadata,
        1 - (c.embedding <=> ${literal}::vector) AS score
      FROM chunks c
      JOIN documents d ON d.id = c.document_id
      WHERE c.knowledge_base_id = ANY(ARRAY[${idParams}]::uuid[])
        AND c.embedding IS NOT NULL
      ORDER BY c.embedding <=> ${literal}::vector
      LIMIT ${topK}
    `);

    return result.rows.map((row) => ({
      chunkId: row.id,
      documentId: row.document_id,
      documentTitle: row.title,
      content: row.content,
      score: Number(row.score),
      metadata: row.metadata,
    }));
  }
}
