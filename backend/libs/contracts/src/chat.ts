import { z } from 'zod';
import { zUuid } from './common';

export const ChatRequestSchema = z.object({
  agentId: zUuid,
  /** Omit to start a new conversation. */
  conversationId: zUuid.optional(),
  message: z.string().min(1).max(8000),
});
export type ChatRequest = z.infer<typeof ChatRequestSchema>;
