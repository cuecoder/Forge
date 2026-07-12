import { Injectable } from '@nestjs/common';
import { count, desc, eq, gte, ne, sql, sum } from 'drizzle-orm';
import {
  TenantConnectionManager,
  tenantContext,
  tenantSchema,
  type TenantDb,
} from '@app/db';
import type { DashboardStats, RunsByDayEntry } from '@forge/contracts';
import { toConversationDto } from '../conversations/conversation-mapper';

const { agents, conversations, documents, usageDaily } = tenantSchema;

const RUNS_WINDOW_DAYS = 30;
const RECENT_CONVERSATIONS_LIMIT = 5;
const DAY_MS = 24 * 60 * 60 * 1000;

/** UTC calendar day (YYYY-MM-DD), matching how `usage_daily` is bucketed. */
function utcDay(date: Date): string {
  return date.toISOString().slice(0, 10);
}

@Injectable()
export class DashboardService {
  constructor(private readonly tenants: TenantConnectionManager) {}

  private async db(): Promise<TenantDb> {
    const { tenantId } = tenantContext.require();
    return this.tenants.get(tenantId);
  }

  async stats(): Promise<DashboardStats> {
    const db = await this.db();
    const now = new Date();
    const today = utcDay(now);
    const windowStart = utcDay(
      new Date(now.getTime() - (RUNS_WINDOW_DAYS - 1) * DAY_MS),
    );

    const [
      [{ value: agentsCount }],
      [{ value: conversationsCount }],
      [{ value: documentsReady }],
      [todayRow],
      usageRows,
      recentRows,
    ] = await Promise.all([
      db.select({ value: count() }).from(agents).where(ne(agents.status, 'archived')),
      db.select({ value: count() }).from(conversations),
      db
        .select({ value: count() })
        .from(documents)
        .where(eq(documents.status, 'ready')),
      db
        .select({ value: sum(usageDaily.messagesCount) })
        .from(usageDaily)
        .where(eq(usageDaily.day, today)),
      db
        .select({ day: usageDaily.day, value: sum(usageDaily.messagesCount) })
        .from(usageDaily)
        .where(gte(usageDaily.day, windowStart))
        .groupBy(usageDaily.day),
      db
        .select({ conversation: conversations, agentName: agents.name })
        .from(conversations)
        .leftJoin(agents, eq(conversations.agentId, agents.id))
        .orderBy(
          sql`${conversations.lastMessageAt} DESC NULLS LAST`,
          desc(conversations.createdAt),
        )
        .limit(RECENT_CONVERSATIONS_LIMIT),
    ]);

    const messagesByDay = new Map<string, number>(
      usageRows.map((row) => [row.day, Number(row.value ?? 0)]),
    );
    const runsByDay: RunsByDayEntry[] = [];
    for (let offset = RUNS_WINDOW_DAYS - 1; offset >= 0; offset -= 1) {
      const date = utcDay(new Date(now.getTime() - offset * DAY_MS));
      // Each chat turn stores exactly one user and one assistant row, so
      // runs (assistant turns) = messagesCount / 2.
      runsByDay.push({
        date,
        runs: Math.floor((messagesByDay.get(date) ?? 0) / 2),
      });
    }

    return {
      agents: agentsCount,
      conversations: conversationsCount,
      documentsReady,
      messagesToday: Number(todayRow?.value ?? 0),
      runsByDay,
      recentConversations: recentRows.map((row) =>
        toConversationDto(row.conversation, row.agentName),
      ),
    };
  }
}
