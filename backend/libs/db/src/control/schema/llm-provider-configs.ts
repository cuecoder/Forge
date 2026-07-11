import { boolean, pgTable, text, timestamp, uuid } from 'drizzle-orm/pg-core';

/**
 * Platform-wide LLM provider configuration. One row per provider
 * (anthropic | openai | ollama); API keys are stored encrypted.
 */
export const llmProviderConfigs = pgTable('llm_provider_configs', {
  id: uuid('id').primaryKey().defaultRandom(),
  provider: text('provider').notNull().unique(),
  apiKeyEncrypted: text('api_key_encrypted'),
  baseUrl: text('base_url'),
  enabled: boolean('enabled').notNull().default(true),
  createdAt: timestamp('created_at', { withTimezone: true })
    .notNull()
    .defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true })
    .notNull()
    .defaultNow(),
});
