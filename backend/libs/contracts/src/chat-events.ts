import { z } from 'zod';
import { zUuid } from './common';
import {
  CitationSchema,
  MessageUsageSchema,
  ToolCallRecordSchema,
} from './messages';

/**
 * SSE wire protocol for streaming chat responses.
 *
 * Framing: each event is serialized as exactly one JSON object per SSE
 * `data:` line. The stream terminates with a final sentinel line:
 *
 *     data: [DONE]
 *
 * The sentinel is NOT a JSON payload and must be checked for before parsing.
 * Event order within a turn: `message_start`, then any interleaving of
 * `token` / `tool_call_start` / `tool_call_result` / `rag_sources`, then
 * `message_complete` (or `error`), then `[DONE]`.
 */
export const ChatEventSchema = z.discriminatedUnion('type', [
  z.object({
    type: z.literal('message_start'),
    conversationId: zUuid,
    messageId: zUuid,
  }),
  z.object({
    type: z.literal('token'),
    delta: z.string(),
  }),
  z.object({
    type: z.literal('tool_call_start'),
    toolCallId: z.string(),
    toolName: z.string(),
    args: z.record(z.string(), z.unknown()),
  }),
  z.object({
    type: z.literal('tool_call_result'),
    toolCallId: z.string(),
    toolName: z.string(),
    result: z.unknown(),
    isError: z.boolean(),
    durationMs: z.number().optional(),
  }),
  z.object({
    type: z.literal('rag_sources'),
    citations: z.array(CitationSchema),
  }),
  z.object({
    type: z.literal('message_complete'),
    messageId: zUuid,
    content: z.string(),
    toolCalls: z.array(ToolCallRecordSchema).optional(),
    citations: z.array(CitationSchema).optional(),
    usage: MessageUsageSchema.optional(),
    finishReason: z.string().optional(),
  }),
  z.object({
    type: z.literal('error'),
    code: z.string(),
    message: z.string(),
  }),
]);
export type ChatEvent = z.infer<typeof ChatEventSchema>;
