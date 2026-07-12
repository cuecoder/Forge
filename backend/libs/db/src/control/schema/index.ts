export * from './tenants';
export * from './users';
export * from './sessions';
export * from './invites';
export * from './provisioning-jobs';
export * from './llm-provider-configs';
export * from './platform-settings';
export * from './tenant-db-pool';

import { tenants } from './tenants';
import { users } from './users';
import { sessions } from './sessions';
import { invites } from './invites';
import { provisioningJobs } from './provisioning-jobs';
import { llmProviderConfigs } from './llm-provider-configs';
import { platformSettings } from './platform-settings';
import { tenantDbPool } from './tenant-db-pool';

export type TenantRow = typeof tenants.$inferSelect;
export type NewTenantRow = typeof tenants.$inferInsert;

export type UserRow = typeof users.$inferSelect;
export type NewUserRow = typeof users.$inferInsert;

export type SessionRow = typeof sessions.$inferSelect;
export type NewSessionRow = typeof sessions.$inferInsert;

export type InviteRow = typeof invites.$inferSelect;
export type NewInviteRow = typeof invites.$inferInsert;

export type ProvisioningJobRow = typeof provisioningJobs.$inferSelect;
export type NewProvisioningJobRow = typeof provisioningJobs.$inferInsert;

export type LlmProviderConfigRow = typeof llmProviderConfigs.$inferSelect;
export type NewLlmProviderConfigRow = typeof llmProviderConfigs.$inferInsert;

export type PlatformSettingRow = typeof platformSettings.$inferSelect;
export type NewPlatformSettingRow = typeof platformSettings.$inferInsert;

export type TenantDbPoolRow = typeof tenantDbPool.$inferSelect;
export type NewTenantDbPoolRow = typeof tenantDbPool.$inferInsert;
