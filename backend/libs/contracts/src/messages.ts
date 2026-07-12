import { z } from 'zod';
import { MessageRoleSchema, zUuid } from './common';

export const ToolCallRecordSchema = z.object({
  id: z.string(),
  toolName: z.string(),
  args: z.record(z.string(), z.unknown()),
  result: z.unknown().optional(),
  isError: z.boolean().optional(),
  durationMs: z.number().optional(),
});
export type ToolCallRecord = z.infer<typeof ToolCallRecordSchema>;

export const CitationSchema = z.object({
  documentId: zUuid,
  documentTitle: z.string(),
  chunkId: zUuid,
  snippet: z.string(),
  /** Retrieval similarity score. */
  score: z.number(),
});
export type Citation = z.infer<typeof CitationSchema>;

export const MessageUsageSchema = z.object({
  inputTokens: z.number().int(),
  outputTokens: z.number().int(),
});
export type MessageUsage = z.infer<typeof MessageUsageSchema>;

export const MessageSchema = z.object({
  id: zUuid,
  conversationId: zUuid,
  role: MessageRoleSchema,
  content: z.string().nullable(),
  toolCalls: z.array(ToolCallRecordSchema).optional(),
  citations: z.array(CitationSchema).optional(),
  usage: MessageUsageSchema.optional(),
  model: z.string().nullable().optional(),
  createdAt: z.iso.datetime(),
});
export type Message = z.infer<typeof MessageSchema>;
