import { z } from 'zod';
import {
  DataSourceStatusSchema,
  DataSourceTypeSchema,
  zUuid,
} from './common';

export const UploadDataSourceConfigSchema = z.object({
  type: z.literal('upload'),
});
export type UploadDataSourceConfig = z.infer<
  typeof UploadDataSourceConfigSchema
>;

export const UrlCrawlDataSourceConfigSchema = z.object({
  type: z.literal('url_crawl'),
  rootUrl: z.url(),
  maxDepth: z.number().int().min(0).max(5).default(2),
  maxPages: z.number().int().min(1).max(500).default(50),
  includePatterns: z.array(z.string()).optional(),
  excludePatterns: z.array(z.string()).optional(),
});
export type UrlCrawlDataSourceConfig = z.infer<
  typeof UrlCrawlDataSourceConfigSchema
>;

export const S3DataSourceConfigSchema = z.object({
  type: z.literal('s3'),
  bucket: z.string().min(1),
  prefix: z.string().optional(),
  region: z.string().min(1),
});
export type S3DataSourceConfig = z.infer<typeof S3DataSourceConfigSchema>;

export const SharepointDataSourceConfigSchema = z.object({
  type: z.literal('sharepoint'),
  siteUrl: z.url(),
  libraryName: z.string().min(1),
});
export type SharepointDataSourceConfig = z.infer<
  typeof SharepointDataSourceConfigSchema
>;

export const DataSourceConfigSchema = z.discriminatedUnion('type', [
  UploadDataSourceConfigSchema,
  UrlCrawlDataSourceConfigSchema,
  S3DataSourceConfigSchema,
  SharepointDataSourceConfigSchema,
]);
export type DataSourceConfig = z.infer<typeof DataSourceConfigSchema>;

export const DataSourceSchema = z.object({
  id: zUuid,
  knowledgeBaseId: zUuid,
  name: z.string(),
  type: DataSourceTypeSchema,
  config: DataSourceConfigSchema,
  status: DataSourceStatusSchema,
  lastSyncedAt: z.iso.datetime().nullable(),
  lastError: z.string().nullable(),
  createdAt: z.iso.datetime(),
});
export type DataSource = z.infer<typeof DataSourceSchema>;

export const CreateDataSourceRequestSchema = z.object({
  name: z.string().min(1),
  config: DataSourceConfigSchema,
  /**
   * Write-only credential values for s3/sharepoint sources
   * (e.g. accessKeyId, secretAccessKey, clientSecret). Never returned by the API.
   */
  secrets: z.record(z.string(), z.string()).optional(),
});
export type CreateDataSourceRequest = z.infer<
  typeof CreateDataSourceRequestSchema
>;

export const UpdateDataSourceRequestSchema = z.object({
  name: z.string().min(1).optional(),
  config: DataSourceConfigSchema.optional(),
  /** Write-only, replaces stored secret values when present. Never returned by the API. */
  secrets: z.record(z.string(), z.string()).optional(),
});
export type UpdateDataSourceRequest = z.infer<
  typeof UpdateDataSourceRequestSchema
>;
