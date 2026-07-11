import type { tenantSchema } from '@app/db';
import type {
  Conversation,
  ConversationSource,
  Message,
} from '@forge/contracts';

/** Maps a tenant `conversations` row to the contract Conversation shape. */
export function toConversationDto(
  row: tenantSchema.ConversationRow,
  agentName?: string | null,
): Conversation {
  return {
    id: row.id,
    agentId: row.agentId,
    ...(agentName ? { agentName } : {}),
    title: row.title,
    source: row.source as ConversationSource,
    messageCount: row.messageCount,
    lastMessageAt: row.lastMessageAt?.toISOString() ?? null,
    createdAt: row.createdAt.toISOString(),
  };
}

/**
 * Maps a tenant `messages` row to the contract Message shape. The jsonb
 * columns were written in contract shape by the chat pipeline and pass
 * through unchanged.
 */
export function toMessageDto(row: tenantSchema.MessageRow): Message {
  return {
    id: row.id,
    conversationId: row.conversationId,
    role: row.role as Message['role'],
    content: row.content,
    ...(row.toolCalls ? { toolCalls: row.toolCalls as Message['toolCalls'] } : {}),
    ...(row.citations ? { citations: row.citations as Message['citations'] } : {}),
    ...(row.usage ? { usage: row.usage as Message['usage'] } : {}),
    model: row.model,
    createdAt: row.createdAt.toISOString(),
  };
}
