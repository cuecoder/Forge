import { getTableConfig } from 'drizzle-orm/pg-core';

import {
  agentKnowledgeBases,
  agentTools,
  chunks,
  toolSecrets,
} from './index';

describe('tenant schema', () => {
  describe('chunks', () => {
    const config = getTableConfig(chunks);

    it('has a nullable vector(1536) embedding column', () => {
      const embedding = config.columns.find((c) => c.name === 'embedding');
      expect(embedding).toBeDefined();
      expect(embedding!.notNull).toBe(false);
      expect(embedding!.columnType).toBe('PgVector');
      expect((embedding as unknown as { dimensions: number }).dimensions).toBe(1536);
    });

    it('has an hnsw index on the embedding column', () => {
      const hnsw = config.indexes.find((i) => i.config.name === 'chunks_embedding_hnsw_idx');
      expect(hnsw).toBeDefined();
      expect(hnsw!.config.method).toBe('hnsw');
    });

    it('has btree indexes on knowledge_base_id and document_id', () => {
      const names = config.indexes.map((i) => i.config.name);
      expect(names).toEqual(
        expect.arrayContaining(['chunks_kb_idx', 'chunks_document_idx']),
      );
    });
  });

  describe('tool_secrets', () => {
    const config = getTableConfig(toolSecrets);

    it('has a unique index on (tool_id, key)', () => {
      const unique = config.indexes.find((i) => i.config.name === 'tool_secrets_tool_key_uq');
      expect(unique).toBeDefined();
      expect(unique!.config.unique).toBe(true);
      const columnNames = unique!.config.columns.map(
        (c) => (c as unknown as { name: string }).name,
      );
      expect(columnNames).toEqual(['tool_id', 'key']);
    });
  });

  describe('composite primary keys', () => {
    it('agent_knowledge_bases has a composite PK on (agent_id, knowledge_base_id)', () => {
      const config = getTableConfig(agentKnowledgeBases);
      expect(config.primaryKeys).toHaveLength(1);
      const pkColumns = config.primaryKeys[0].columns.map((c) => c.name);
      expect(pkColumns).toEqual(['agent_id', 'knowledge_base_id']);
    });

    it('agent_tools has a composite PK on (agent_id, tool_id)', () => {
      const config = getTableConfig(agentTools);
      expect(config.primaryKeys).toHaveLength(1);
      const pkColumns = config.primaryKeys[0].columns.map((c) => c.name);
      expect(pkColumns).toEqual(['agent_id', 'tool_id']);
    });
  });
});
