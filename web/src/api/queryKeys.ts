/**
 * Central registry of TanStack Query keys. Every query/invalidation in the
 * app must build its key from here so cache invalidation stays coherent.
 */
export const qk = {
  auth: {
    me: ['auth', 'me'] as const,
  },
  setup: {
    status: ['setup', 'status'] as const,
  },
  dashboard: {
    stats: ['dashboard', 'stats'] as const,
  },
  agents: {
    root: ['agents'] as const,
    list: (params?: Record<string, unknown>) => ['agents', 'list', params ?? {}] as const,
    detail: (id: string) => ['agents', 'detail', id] as const,
  },
  kb: {
    root: ['kb'] as const,
    list: (params?: Record<string, unknown>) => ['kb', 'list', params ?? {}] as const,
    detail: (id: string) => ['kb', 'detail', id] as const,
    documents: (kbId: string, params?: Record<string, unknown>) =>
      ['kb', kbId, 'documents', params ?? {}] as const,
    sources: (kbId: string) => ['kb', kbId, 'sources'] as const,
    ingestion: (kbId: string) => ['kb', kbId, 'ingestion'] as const,
  },
  tools: {
    root: ['tools'] as const,
    list: (params?: Record<string, unknown>) => ['tools', 'list', params ?? {}] as const,
    detail: (id: string) => ['tools', 'detail', id] as const,
    catalog: ['tools', 'catalog'] as const,
  },
  conversations: {
    root: ['conversations'] as const,
    list: (params?: Record<string, unknown>) =>
      ['conversations', 'list', params ?? {}] as const,
    detail: (id: string) => ['conversations', 'detail', id] as const,
    messages: (id: string) => ['conversations', id, 'messages'] as const,
  },
  chat: {
    conversations: (agentId: string) => ['chat', 'conversations', agentId] as const,
  },
  team: {
    members: ['team', 'members'] as const,
    invites: ['team', 'invites'] as const,
  },
  settings: {
    llm: ['settings', 'llm'] as const,
  },
} as const
