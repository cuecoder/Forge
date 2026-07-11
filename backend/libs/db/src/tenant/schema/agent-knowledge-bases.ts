import { pgTable, primaryKey, uuid } from 'drizzle-orm/pg-core';

import { agents } from './agents';
import { knowledgeBases } from './knowledge-bases';

export const agentKnowledgeBases = pgTable(
  'agent_knowledge_bases',
  {
    agentId: uuid('agent_id')
      .notNull()
      .references(() => agents.id, { onDelete: 'cascade' }),
    knowledgeBaseId: uuid('knowledge_base_id')
      .notNull()
      .references(() => knowledgeBases.id, { onDelete: 'cascade' }),
  },
  (t) => [primaryKey({ columns: [t.agentId, t.knowledgeBaseId] })],
);
