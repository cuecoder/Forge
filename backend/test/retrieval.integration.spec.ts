import { drizzle, type NodePgDatabase } from 'drizzle-orm/node-postgres';
import { Pool } from 'pg';
import { runTenantMigrations } from '@app/db';
import {
  RetrievalService,
  toVectorLiteral,
  type Embedder,
} from '@app/rag';
import {
  createScratchDb,
  dropScratchDb,
  scratchDbName,
  scratchDbUrl,
} from './scratch-db';

/**
 * Runs RetrievalService.search against a real pgvector database seeded with
 * chunks whose embeddings are known unit vectors (e1..e4), so the expected
 * cosine ranking is analytically known. Covers ordering, score monotonicity,
 * knowledge-base filtering and the topK cap.
 */

const DIM = 1536;

/** Unit vector along the given axis (e.g. axis 0 => e1). */
function axisVector(axis: number): number[] {
  const v = new Array<number>(DIM).fill(0);
  v[axis] = 1;
  return v;
}

/**
 * Query vector with strictly decreasing affinity e2 > e1 > e3 > e4 so the
 * expected ordering has no ties. Cosine similarity to e_i is q_i / |q|.
 */
const QUERY_VECTOR = (() => {
  const v = new Array<number>(DIM).fill(0);
  v[0] = 0.05; // e1
  v[1] = 0.9; // e2  <- best match
  v[2] = 0.02; // e3
  v[3] = 0.01; // e4
  return v;
})();

const stubEmbedder: Embedder = {
  dim: DIM,
  embed: (texts: string[]) =>
    Promise.resolve(texts.map(() => QUERY_VECTOR)),
};

describe('RetrievalService.search (real pgvector)', () => {
  const dbName = scratchDbName('retr');
  const retrieval = new RetrievalService();
  let pool: Pool;
  let db: NodePgDatabase<Record<string, unknown>>;
  let kbAId: string;
  let kbBId: string;

  beforeAll(async () => {
    const url = await createScratchDb(dbName);
    await runTenantMigrations(url);
    pool = new Pool({ connectionString: url, max: 2 });
    // Same cast the agent factory uses when handing a tenant db to search().
    db = drizzle(pool) as unknown as NodePgDatabase<Record<string, unknown>>;

    const insertKb = async (name: string): Promise<string> => {
      const result = await pool.query<{ id: string }>(
        `INSERT INTO knowledge_bases
           (name, embedding_provider, embedding_model, embedding_dim)
         VALUES ($1, 'fake', 'fake-embedding', $2)
         RETURNING id`,
        [name, DIM],
      );
      return result.rows[0].id;
    };
    const insertDocument = async (
      kbId: string,
      title: string,
    ): Promise<string> => {
      const result = await pool.query<{ id: string }>(
        `INSERT INTO documents
           (knowledge_base_id, title, source_uri, mime_type, content_hash, status)
         VALUES ($1, $2, $3, 'text/plain', $4, 'ready')
         RETURNING id`,
        [kbId, title, `upload://${title}`, `hash-${title}`],
      );
      return result.rows[0].id;
    };
    const insertChunk = async (
      docId: string,
      kbId: string,
      index: number,
      content: string,
      embedding: number[],
    ): Promise<void> => {
      await pool.query(
        `INSERT INTO chunks
           (document_id, knowledge_base_id, chunk_index, content, embedding)
         VALUES ($1, $2, $3, $4, $5::vector)`,
        [docId, kbId, index, content, toVectorLiteral(embedding)],
      );
    };

    kbAId = await insertKb('kb-a');
    kbBId = await insertKb('kb-b');
    const docAId = await insertDocument(kbAId, 'doc-a');
    const docBId = await insertDocument(kbBId, 'doc-b');

    // kb A: four chunks along four different axes.
    for (let i = 0; i < 4; i++) {
      await insertChunk(docAId, kbAId, i, `chunk-${i + 1}`, axisVector(i));
    }
    // kb B: a chunk identical to the best match, to prove kb filtering.
    await insertChunk(docBId, kbBId, 0, 'other-kb-chunk', axisVector(1));
    // kb A: a chunk without an embedding must never be returned.
    await pool.query(
      `INSERT INTO chunks (document_id, knowledge_base_id, chunk_index, content)
       VALUES ($1, $2, 99, 'unembedded-chunk')`,
      [docAId, kbAId],
    );
  });

  afterAll(async () => {
    await pool.end();
    await dropScratchDb(dbName);
  });

  it('ranks by cosine similarity with the known best match first', async () => {
    const results = await retrieval.search({
      db,
      embedder: stubEmbedder,
      query: 'which chunk?',
      knowledgeBaseIds: [kbAId],
    });

    expect(results.map((r) => r.content)).toEqual([
      'chunk-2',
      'chunk-1',
      'chunk-3',
      'chunk-4',
    ]);
    expect(results[0].documentTitle).toBe('doc-a');

    // Analytic cosine: q_axis / |q| for each axis-aligned chunk embedding.
    const norm = Math.hypot(...QUERY_VECTOR);
    expect(results[0].score).toBeCloseTo(0.9 / norm, 3);
    expect(results[1].score).toBeCloseTo(0.05 / norm, 3);
  });

  it('returns strictly descending scores', async () => {
    const results = await retrieval.search({
      db,
      embedder: stubEmbedder,
      query: 'which chunk?',
      knowledgeBaseIds: [kbAId],
    });

    expect(results.length).toBeGreaterThan(1);
    for (let i = 1; i < results.length; i++) {
      expect(results[i].score).toBeLessThan(results[i - 1].score);
    }
  });

  it('only searches the requested knowledge bases', async () => {
    const fromA = await retrieval.search({
      db,
      embedder: stubEmbedder,
      query: 'which chunk?',
      knowledgeBaseIds: [kbAId],
    });
    expect(fromA.map((r) => r.content)).not.toContain('other-kb-chunk');

    const fromB = await retrieval.search({
      db,
      embedder: stubEmbedder,
      query: 'which chunk?',
      knowledgeBaseIds: [kbBId],
    });
    expect(fromB.map((r) => r.content)).toEqual(['other-kb-chunk']);
    expect(fromB[0].documentTitle).toBe('doc-b');
  });

  it('caps results at topK while keeping the best matches', async () => {
    const results = await retrieval.search({
      db,
      embedder: stubEmbedder,
      query: 'which chunk?',
      knowledgeBaseIds: [kbAId, kbBId],
      topK: 2,
    });

    expect(results).toHaveLength(2);
    // e2-aligned chunks from both kbs tie for first; both beat everything else.
    expect(results.map((r) => r.content).sort()).toEqual([
      'chunk-2',
      'other-kb-chunk',
    ]);
  });

  it('skips chunks with NULL embeddings', async () => {
    const results = await retrieval.search({
      db,
      embedder: stubEmbedder,
      query: 'which chunk?',
      knowledgeBaseIds: [kbAId],
      topK: 50,
    });
    expect(results.map((r) => r.content)).not.toContain('unembedded-chunk');
  });

  it('returns [] without touching the database when no kb ids are given', async () => {
    const results = await retrieval.search({
      db,
      embedder: stubEmbedder,
      query: 'which chunk?',
      knowledgeBaseIds: [],
    });
    expect(results).toEqual([]);
  });
});
