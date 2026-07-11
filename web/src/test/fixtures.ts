import {
  AgentListResponseSchema,
  AgentSchema,
  AuthUserSchema,
  ConversationListResponseSchema,
  DocumentListResponseSchema,
  KnowledgeBaseSchema,
  MeResponseSchema,
  type Agent,
  type AgentListResponse,
  type AuthUser,
  type ChatEvent,
  type ConversationListResponse,
  type DocumentListResponse,
  type KnowledgeBase,
  type MeResponse,
  type RefreshResponse,
  type SetupStatusResponse,
} from '@forge/contracts'

// Stable ids so tests can assert on relationships between fixtures.
export const ids = {
  tenant: '11111111-1111-4111-8111-111111111111',
  owner: '22222222-2222-4222-8222-222222222222',
  member: '33333333-3333-4333-8333-333333333333',
  agentSupport: '44444444-4444-4444-8444-444444444444',
  agentNova: '55555555-5555-4555-8555-555555555555',
  kb: '66666666-6666-4666-8666-666666666666',
  document: '77777777-7777-4777-8777-777777777777',
  conversation: '88888888-8888-4888-8888-888888888888',
  message: '99999999-9999-4999-8999-999999999999',
} as const

/** Wrap items in the standard paginated list envelope. */
export function paginate<T>(items: T[], overrides?: Partial<{ total: number; page: number; pageSize: number }>) {
  return {
    items,
    total: overrides?.total ?? items.length,
    page: overrides?.page ?? 1,
    pageSize: overrides?.pageSize ?? 20,
  }
}

// Auth / setup ----------------------------------------------------------------

export const ownerUser: AuthUser = AuthUserSchema.parse({
  id: ids.owner,
  email: 'owner@acme.test',
  name: 'Olive Owner',
  role: 'owner',
  tenantId: ids.tenant,
})

export const memberUser: AuthUser = AuthUserSchema.parse({
  id: ids.member,
  email: 'member@acme.test',
  name: 'Mel Member',
  role: 'member',
  tenantId: ids.tenant,
})

export const meResponse: MeResponse = MeResponseSchema.parse({
  user: ownerUser,
  tenant: {
    id: ids.tenant,
    name: 'Acme Inc',
    slug: 'acme',
    status: 'active',
  },
})

export const setupStatusDone: SetupStatusResponse = { needsSetup: false }

export const refreshResponse: RefreshResponse = {
  accessToken: 'test-access-token',
}

// Agents ----------------------------------------------------------------------

export const agentSupport: Agent = AgentSchema.parse({
  id: ids.agentSupport,
  name: 'Support Copilot',
  description: 'Answers customer questions from the help center.',
  systemPrompt: 'You are a helpful support agent.',
  provider: 'anthropic',
  model: 'claude-sonnet-4-5',
  retrievalEnabled: true,
  retrievalTopK: 6,
  maxToolSteps: 6,
  status: 'active',
  knowledgeBaseIds: [ids.kb],
  toolIds: [],
  publicTokenPrefix: 'pub_abc1',
  widgetConfig: null,
  runsCount: 42,
  lastRunAt: '2026-07-10T09:30:00.000Z',
  createdAt: '2026-06-01T08:00:00.000Z',
  updatedAt: '2026-07-10T09:30:00.000Z',
})

export const agentNova: Agent = AgentSchema.parse({
  id: ids.agentNova,
  name: 'Nova Draft',
  description: null,
  systemPrompt: '',
  provider: null,
  model: null,
  retrievalEnabled: true,
  retrievalTopK: 6,
  maxToolSteps: 6,
  status: 'draft',
  knowledgeBaseIds: [],
  toolIds: [],
  publicTokenPrefix: null,
  widgetConfig: null,
  runsCount: 0,
  lastRunAt: null,
  createdAt: '2026-07-01T10:00:00.000Z',
  updatedAt: '2026-07-01T10:00:00.000Z',
})

export const agentsPage: AgentListResponse = AgentListResponseSchema.parse(
  paginate([agentSupport, agentNova]),
)

// Knowledge -------------------------------------------------------------------

export const kbFixture: KnowledgeBase = KnowledgeBaseSchema.parse({
  id: ids.kb,
  name: 'Help Center',
  description: 'Product docs and FAQ articles.',
  chunkSize: 1000,
  chunkOverlap: 150,
  embeddingProvider: 'openai',
  embeddingModel: 'text-embedding-3-small',
  embeddingDim: 1536,
  documentCount: 1,
  chunkCount: 24,
  createdAt: '2026-06-05T08:00:00.000Z',
  updatedAt: '2026-07-09T16:00:00.000Z',
})

export const documentsPage: DocumentListResponse = DocumentListResponseSchema.parse(
  paginate([
    {
      id: ids.document,
      knowledgeBaseId: ids.kb,
      dataSourceId: null,
      title: 'getting-started.pdf',
      sourceUri: 'upload://getting-started.pdf',
      mimeType: 'application/pdf',
      status: 'ready',
      error: null,
      chunkCount: 24,
      sizeBytes: 482133,
      createdAt: '2026-07-09T15:00:00.000Z',
      updatedAt: '2026-07-09T16:00:00.000Z',
    },
  ]),
)

// Conversations ---------------------------------------------------------------

export const conversationsPage: ConversationListResponse =
  ConversationListResponseSchema.parse(
    paginate([
      {
        id: ids.conversation,
        agentId: ids.agentSupport,
        agentName: 'Support Copilot',
        title: 'Refund policy question',
        source: 'widget',
        messageCount: 4,
        lastMessageAt: '2026-07-10T11:00:00.000Z',
        createdAt: '2026-07-10T10:55:00.000Z',
      },
    ]),
  )

// Chat events -----------------------------------------------------------------

/** Canonical happy-path event sequence for one streamed chat turn. */
export const chatTurnEvents: ChatEvent[] = [
  { type: 'message_start', conversationId: ids.conversation, messageId: ids.message },
  { type: 'token', delta: 'Hel' },
  { type: 'token', delta: 'lo!' },
  {
    type: 'tool_call_start',
    toolCallId: 'call_1',
    toolName: 'kb_search',
    args: { query: 'refunds' },
  },
  {
    type: 'tool_call_result',
    toolCallId: 'call_1',
    toolName: 'kb_search',
    result: { hits: 2 },
    isError: false,
  },
  {
    type: 'rag_sources',
    citations: [
      {
        documentId: ids.document,
        documentTitle: 'getting-started.pdf',
        chunkId: ids.kb,
        snippet: 'Refunds are processed within 5 days.',
        score: 0.92,
      },
    ],
  },
  {
    type: 'message_complete',
    messageId: ids.message,
    content: 'Hello!',
    usage: { inputTokens: 10, outputTokens: 5 },
  },
]
