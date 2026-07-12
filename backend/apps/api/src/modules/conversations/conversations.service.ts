import { Injectable, NotFoundException } from '@nestjs/common';
import { and, asc, count, desc, eq, sql, type SQL } from 'drizzle-orm';
import { buildPage, toOffset, type Page } from '@app/common';
import {
  TenantConnectionManager,
  tenantContext,
  tenantSchema,
  type TenantDb,
} from '@app/db';
import type {
  Conversation,
  ConversationListQuery,
  Message,
  OkResponse,
} from '@forge/contracts';
import { toConversationDto, toMessageDto } from './conversation-mapper';

const { agents, conversations, messages } = tenantSchema;

@Injectable()
export class ConversationsService {
  constructor(private readonly tenants: TenantConnectionManager) {}

  private async db(): Promise<TenantDb> {
    const { tenantId } = tenantContext.require();
    return this.tenants.get(tenantId);
  }

  async list(query: ConversationListQuery): Promise<Page<Conversation>> {
    const db = await this.db();
    const filters: SQL[] = [];
    if (query.agentId) {
      filters.push(eq(conversations.agentId, query.agentId));
    }
    if (query.source) {
      filters.push(eq(conversations.source, query.source));
    }
    const where = filters.length > 0 ? and(...filters) : undefined;

    const [rows, [{ value: total }]] = await Promise.all([
      db
        .select({ conversation: conversations, agentName: agents.name })
        .from(conversations)
        .leftJoin(agents, eq(conversations.agentId, agents.id))
        .where(where)
        .orderBy(
          sql`${conversations.lastMessageAt} DESC NULLS LAST`,
          desc(conversations.createdAt),
        )
        .limit(query.pageSize)
        .offset(toOffset(query.page, query.pageSize)),
      db.select({ value: count() }).from(conversations).where(where),
    ]);

    return buildPage(
      rows.map((row) => toConversationDto(row.conversation, row.agentName)),
      total,
      query.page,
      query.pageSize,
    );
  }

  async get(id: string): Promise<Conversation> {
    const db = await this.db();
    const [row] = await db
      .select({ conversation: conversations, agentName: agents.name })
      .from(conversations)
      .leftJoin(agents, eq(conversations.agentId, agents.id))
      .where(eq(conversations.id, id))
      .limit(1);
    if (!row) {
      throw this.notFound();
    }
    return toConversationDto(row.conversation, row.agentName);
  }

  async listMessages(id: string): Promise<Message[]> {
    const db = await this.db();
    const [conversation] = await db
      .select({ id: conversations.id })
      .from(conversations)
      .where(eq(conversations.id, id))
      .limit(1);
    if (!conversation) {
      throw this.notFound();
    }
    const rows = await db
      .select()
      .from(messages)
      .where(eq(messages.conversationId, id))
      .orderBy(asc(messages.createdAt));
    return rows.map(toMessageDto);
  }

  async remove(id: string): Promise<OkResponse> {
    const db = await this.db();
    const deleted = await db
      .delete(conversations)
      .where(eq(conversations.id, id))
      .returning({ id: conversations.id });
    if (deleted.length === 0) {
      throw this.notFound();
    }
    return { ok: true };
  }

  private notFound(): NotFoundException {
    return new NotFoundException({
      code: 'CONVERSATION_NOT_FOUND',
      message: 'Conversation does not exist',
    });
  }
}
