export * from './knowledge-bases';
export * from './data-sources';
export * from './documents';
export * from './chunks';
export * from './agents';
export * from './agent-knowledge-bases';
export * from './agent-tools';
export * from './tools';
export * from './tool-secrets';
export * from './agent-public-tokens';
export * from './agent-widget-configs';
export * from './conversations';
export * from './messages';
export * from './usage-daily';
export * from './ingestion-runs';
export * from './tenant-meta';

import { agentKnowledgeBases } from './agent-knowledge-bases';
import { agentPublicTokens } from './agent-public-tokens';
import { agentTools } from './agent-tools';
import { agentWidgetConfigs } from './agent-widget-configs';
import { agents } from './agents';
import { chunks } from './chunks';
import { conversations } from './conversations';
import { dataSources } from './data-sources';
import { documents } from './documents';
import { ingestionRuns } from './ingestion-runs';
import { knowledgeBases } from './knowledge-bases';
import { messages } from './messages';
import { tenantMeta } from './tenant-meta';
import { toolSecrets } from './tool-secrets';
import { tools } from './tools';
import { usageDaily } from './usage-daily';

export type KnowledgeBaseRow = typeof knowledgeBases.$inferSelect;
export type KnowledgeBaseInsert = typeof knowledgeBases.$inferInsert;

export type DataSourceRow = typeof dataSources.$inferSelect;
export type DataSourceInsert = typeof dataSources.$inferInsert;

export type DocumentRow = typeof documents.$inferSelect;
export type DocumentInsert = typeof documents.$inferInsert;

export type ChunkRow = typeof chunks.$inferSelect;
export type ChunkInsert = typeof chunks.$inferInsert;

export type AgentRow = typeof agents.$inferSelect;
export type AgentInsert = typeof agents.$inferInsert;

export type AgentKnowledgeBaseRow = typeof agentKnowledgeBases.$inferSelect;
export type AgentKnowledgeBaseInsert = typeof agentKnowledgeBases.$inferInsert;

export type AgentToolRow = typeof agentTools.$inferSelect;
export type AgentToolInsert = typeof agentTools.$inferInsert;

export type ToolRow = typeof tools.$inferSelect;
export type ToolInsert = typeof tools.$inferInsert;

export type ToolSecretRow = typeof toolSecrets.$inferSelect;
export type ToolSecretInsert = typeof toolSecrets.$inferInsert;

export type AgentPublicTokenRow = typeof agentPublicTokens.$inferSelect;
export type AgentPublicTokenInsert = typeof agentPublicTokens.$inferInsert;

export type AgentWidgetConfigRow = typeof agentWidgetConfigs.$inferSelect;
export type AgentWidgetConfigInsert = typeof agentWidgetConfigs.$inferInsert;

export type ConversationRow = typeof conversations.$inferSelect;
export type ConversationInsert = typeof conversations.$inferInsert;

export type MessageRow = typeof messages.$inferSelect;
export type MessageInsert = typeof messages.$inferInsert;

export type UsageDailyRow = typeof usageDaily.$inferSelect;
export type UsageDailyInsert = typeof usageDaily.$inferInsert;

export type IngestionRunRow = typeof ingestionRuns.$inferSelect;
export type IngestionRunInsert = typeof ingestionRuns.$inferInsert;

export type TenantMetaRow = typeof tenantMeta.$inferSelect;
export type TenantMetaInsert = typeof tenantMeta.$inferInsert;
