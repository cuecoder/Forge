import { z } from 'zod';
import {
  ConversationSourceSchema,
  PageQuerySchema,
  paginated,
  zUuid,
} from './common';

export const ConversationSchema = z.object({
  id: zUuid,
  agentId: zUuid,
  /** Denormalized for list views. */
  agentName: z.string().optional(),
  title: z.string().nullable(),
  source: ConversationSourceSchema,
  messageCount: z.number().int(),
  lastMessageAt: z.iso.datetime().nullable(),
  createdAt: z.iso.datetime(),
});
export type Conversation = z.infer<typeof ConversationSchema>;

export const ConversationListQuerySchema = PageQuerySchema.extend({
  agentId: zUuid.optional(),
  source: ConversationSourceSchema.optional(),
});
export type ConversationListQuery = z.infer<typeof ConversationListQuerySchema>;

export const ConversationListResponseSchema = paginated(ConversationSchema);
export type ConversationListResponse = z.infer<
  typeof ConversationListResponseSchema
>;
