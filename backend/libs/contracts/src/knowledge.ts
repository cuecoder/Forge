import { z } from 'zod';
import { LlmProviderSchema, zUuid } from './common';

export const KnowledgeBaseSchema = z.object({
  id: zUuid,
  name: z.string(),
  description: z.string().nullable(),
  chunkSize: z.number().int().default(1000),
  chunkOverlap: z.number().int().default(150),
  embeddingProvider: LlmProviderSchema,
  embeddingModel: z.string(),
  embeddingDim: z.number().int(),
  documentCount: z.number().int(),
  chunkCount: z.number().int(),
  createdAt: z.iso.datetime(),
  updatedAt: z.iso.datetime(),
});
export type KnowledgeBase = z.infer<typeof KnowledgeBaseSchema>;

export const CreateKnowledgeBaseRequestSchema = z.object({
  name: z.string().min(1),
  description: z.string().optional(),
  chunkSize: z.number().int().min(1).optional(),
  chunkOverlap: z.number().int().min(0).optional(),
});
export type CreateKnowledgeBaseRequest = z.infer<
  typeof CreateKnowledgeBaseRequestSchema
>;

export const UpdateKnowledgeBaseRequestSchema = z
  .object({
    name: z.string().min(1),
    description: z.string(),
    chunkSize: z.number().int().min(1),
    chunkOverlap: z.number().int().min(0),
  })
  .partial();
export type UpdateKnowledgeBaseRequest = z.infer<
  typeof UpdateKnowledgeBaseRequestSchema
>;
