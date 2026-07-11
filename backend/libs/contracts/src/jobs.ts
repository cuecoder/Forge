import { z } from 'zod';
import { IngestionRunStatusSchema, zUuid } from './common';

export const JobStatusResponseSchema = z.object({
  id: z.string(),
  status: z.string(),
  /** 0-100 when the job reports progress. */
  progress: z.number().optional(),
  error: z.string().nullable(),
});
export type JobStatusResponse = z.infer<typeof JobStatusResponseSchema>;

export const IngestionRunSchema = z.object({
  id: zUuid,
  /** Run kind, e.g. 'upload', 'url_crawl', 's3_sync'. */
  kind: z.string(),
  status: IngestionRunStatusSchema,
  documentsTotal: z.number().int(),
  documentsDone: z.number().int(),
  documentsFailed: z.number().int(),
  error: z.string().nullable(),
  startedAt: z.iso.datetime().nullable(),
});
export type IngestionRun = z.infer<typeof IngestionRunSchema>;

export const IngestionStatusResponseSchema = z.object({
  /** Document counts keyed by DocumentStatus. */
  documentsByStatus: z.record(z.string(), z.number()),
  activeRuns: z.array(IngestionRunSchema),
});
export type IngestionStatusResponse = z.infer<
  typeof IngestionStatusResponseSchema
>;
