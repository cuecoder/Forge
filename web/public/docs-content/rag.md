# RAG Pipeline

How Forge turns your documents and sources into searchable knowledge, and how
it retrieves context for agent replies.

> Lives in `@app/rag` + the `worker` app. Vectors are stored in pgvector
> inside each tenant DB. See [Tenancy](./tenancy.md).

## Concepts

- **Knowledge base (KB)** — a named collection an agent can retrieve from.
  Chunking (`chunkSize`/`chunkOverlap`, defaults 1000/150) and the embedding
  provider/model/dimension are configured per KB.
- **Data source** — where content comes from (`upload` / `url_crawl` / `s3` /
  `sharepoint`), attached to a KB.
- **Document** — one ingested item (a file, a crawled page).
- **Chunk** — a slice of a document with an `embedding` vector.
- **Ingestion run** — one batch of processing (an upload or a sync), with
  status `queued → running → completed | partial | failed`.

## Ingestion sources

Each source implements a pluggable connector interface
(`fetch() → RawDocument[]`):

| Source | Status | Notes |
|--------|--------|-------|
| **Upload** | Implemented | PDF, DOCX, HTML, plain text, Markdown, JSON. Per-file limit `UPLOAD_MAX_BYTES` (default 25 MB). Files are magic-byte checked against their claimed type and deduped by sha256 content hash. |
| **Site crawl** | Implemented | Breadth-first, same-origin, honors `robots.txt`. Config: `rootUrl`, `maxDepth` (0–5, default 2), `maxPages` (1–500, default 50), include/exclude patterns. |
| **S3** | Placeholder | Config accepted by the API; `fetch()` rejects with `NOT_IMPLEMENTED`. |
| **SharePoint** | Placeholder | Config accepted by the API; `fetch()` rejects with `NOT_IMPLEMENTED`. |

## Pipeline (worker queues)

```
upload / sync ──▶ [ingest]   extract text (pdf/docx/html/text)
                     │       recursive chunking (per-KB size + overlap)
                     │       chunks stored, one embed job per document
                     ▼
                  [embed]    batch-embed chunks via @app/llm
                     │       write vectors, mark document ready
                     ▼
        tenant DB chunks.embedding (pgvector, HNSW cosine index)
```

- Queues are BullMQ (`ingest`, `crawl`, `embed`); every job carries
  `tenantId` to resolve the correct tenant DB.
- Each **document** advances through
  `pending → extracting → chunking → embedding → ready`, or lands in
  `failed` with the error recorded on the row. One failed document does not
  abort the run — the run finishes `partial`.
- Chunking uses a recursive character splitter (paragraph → line → sentence →
  word separators, hard split as last resort) with per-KB **size** and
  **overlap**.
- Embeddings come from the KB's configured
  [embedding provider](./llm-providers.md).

## Storage

Chunks live in the tenant DB:

```
chunks(
  id, document_id, knowledge_base_id,
  chunk_index,
  content    text,
  embedding  vector(<dim>),   -- dim set per tenant at provision time
  ...
)
```

An **HNSW** index (`vector_cosine_ops`) on `embedding` serves fast KNN. The
vector dimension defaults to `EMBEDDING_DIM` (1536) and is applied to each
tenant DB during provisioning.

## Retrieval

At query time (`RetrievalService.search`):

1. Embed the query with the KB's `EmbeddingClient`.
2. Run a cosine KNN search in the tenant DB:

   ```sql
   SELECT c.content, 1 - (c.embedding <=> $query::vector) AS score
   FROM chunks c
   WHERE c.knowledge_base_id = ANY($selectedKbs)
   ORDER BY c.embedding <=> $query::vector
   LIMIT $topK;    -- default 6, per-agent retrievalTopK
   ```

3. Return the top-k chunks (content, document title, score) as context.

Retrieval is exposed to the agent as the built-in `search_knowledge_base`
tool (see [Agents](./agents.md)), so the model pulls context as part of the
tool-calling loop. Each retrieval also emits a `rag_sources` SSE event with
citation snippets while the reply is still streaming.

## Re-ingestion & updates

- `POST /data-sources/:id/sync` re-runs a crawl source on demand; uploads
  dedupe repeated files by content hash.
- Scheduled re-syncs and update/removal detection for changed source content
  are _(planned)_.
