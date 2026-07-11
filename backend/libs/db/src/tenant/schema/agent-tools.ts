import { pgTable, primaryKey, uuid } from 'drizzle-orm/pg-core';

import { agents } from './agents';
import { tools } from './tools';

export const agentTools = pgTable(
  'agent_tools',
  {
    agentId: uuid('agent_id')
      .notNull()
      .references(() => agents.id, { onDelete: 'cascade' }),
    toolId: uuid('tool_id')
      .notNull()
      .references(() => tools.id, { onDelete: 'cascade' }),
  },
  (t) => [primaryKey({ columns: [t.agentId, t.toolId] })],
);
