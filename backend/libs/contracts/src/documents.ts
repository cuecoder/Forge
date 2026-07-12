import { z } from 'zod';
import { DocumentStatusSchema, paginated, zUuid } from './common';

export const DocumentSchema = z.object({
  id: zUuid,
  knowledgeBaseId: zUuid,
  dataSourceId: zUuid.nullable(),
  title: z.string(),
  sourceUri: z.string(),
  mimeType: z.string(),
  status: DocumentStatusSchema,
  error: z.string().nullable(),
  chunkCount: z.number().int(),
  sizeBytes: z.number().nullable(),
  createdAt: z.iso.datetime(),
  updatedAt: z.iso.datetime(),
});
export type Document = z.infer<typeof DocumentSchema>;

export const DocumentListResponseSchema = paginated(DocumentSchema);
export type DocumentListResponse = z.infer<typeof DocumentListResponseSchema>;

export const UploadResponseSchema = z.object({
  documents: z.array(DocumentSchema),
  /** Ingestion run tracking the processing of the uploaded documents. */
  runId: zUuid,
});
export type UploadResponse = z.infer<typeof UploadResponseSchema>;
