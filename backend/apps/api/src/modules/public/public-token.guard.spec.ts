import type { ExecutionContext } from '@nestjs/common';
import { HttpException } from '@nestjs/common';
import { mintPublicToken } from '@app/common';
import {
  tenantSchema,
  type TenantConnectionManager,
  type TenantDb,
} from '@app/db';
import {
  PublicTokenGuard,
  type RequestWithPublicCtx,
} from './public-token.guard';

const TENANT_ID = '55555555-5555-4555-8555-555555555555';
const AGENT_ID = '11111111-1111-4111-8111-111111111111';
const TOKEN_ID = '66666666-6666-4666-8666-666666666666';
const ALLOWED_ORIGIN = 'https://shop.example';

// ---------------------------------------------------------------------------
// Drizzle stub: select calls resolve `selectResults` in order; updates are
// recorded (same pattern as the chat-stream spec).
// ---------------------------------------------------------------------------

interface RecordedUpdate {
  table: unknown;
  set: Record<string, unknown>;
}

interface DbStub {
  db: TenantDb;
  updates: RecordedUpdate[];
}

function createDbStub(selectResults: unknown[][]): DbStub {
  const updates: RecordedUpdate[] = [];
  let selectIndex = 0;

  const selectChain = (): unknown => {
    const index = selectIndex;
    selectIndex += 1;
    const chain: Record<string, unknown> = {};
    for (const method of ['from', 'where', 'limit']) {
      chain[method] = () => chain;
    }
    chain.then = (
      resolve: (rows: unknown[]) => unknown,
      reject: (error: unknown) => unknown,
    ) => Promise.resolve(selectResults[index] ?? []).then(resolve, reject);
    return chain;
  };

  const db = {
    select: () => selectChain(),
    update: (table: unknown) => ({
      set: (set: Record<string, unknown>) => {
        updates.push({ table, set });
        return { where: () => Promise.resolve() };
      },
    }),
  } as unknown as TenantDb;

  return { db, updates };
}

function makeManager(db: TenantDb): TenantConnectionManager {
  return { get: jest.fn().mockResolvedValue(db) } as unknown as TenantConnectionManager;
}

// ---------------------------------------------------------------------------
// Fixtures
// ---------------------------------------------------------------------------

function makeTokenRow(
  overrides: Partial<tenantSchema.AgentPublicTokenRow> = {},
): tenantSchema.AgentPublicTokenRow {
  return {
    id: TOKEN_ID,
    agentId: AGENT_ID,
    tokenHash: 'unused-in-stub',
    tokenPrefix: 'pub_xxx',
    status: 'active',
    lastUsedAt: null,
    revokedAt: null,
    createdAt: new Date(),
    ...overrides,
  };
}

function makeAgentRow(): tenantSchema.AgentRow {
  return {
    id: AGENT_ID,
    name: 'Support Agent',
    description: null,
    systemPrompt: '',
    provider: null,
    model: null,
    maxOutputTokens: null,
    retrievalEnabled: false,
    retrievalTopK: 6,
    maxToolSteps: 6,
    status: 'published',
    runsCount: 0,
    lastRunAt: null,
    createdAt: new Date(),
    updatedAt: new Date(),
  };
}

function makeWidgetConfig(
  overrides: Partial<tenantSchema.AgentWidgetConfigRow> = {},
): tenantSchema.AgentWidgetConfigRow {
  return {
    agentId: AGENT_ID,
    allowedOrigins: [ALLOWED_ORIGIN],
    theme: {},
    rateLimitPerMinute: 20,
    enabled: true,
    createdAt: new Date(),
    updatedAt: new Date(),
    ...overrides,
  };
}

function makeContext(overrides: {
  authorization?: string;
  origin?: string;
  queryToken?: string;
}): { context: ExecutionContext; request: RequestWithPublicCtx } {
  const headers: Record<string, string> = {};
  if (overrides.authorization) {
    headers.authorization = overrides.authorization;
  }
  if (overrides.origin) {
    headers.origin = overrides.origin;
  }
  const request = {
    method: 'POST',
    headers,
    query: overrides.queryToken ? { token: overrides.queryToken } : {},
  } as unknown as RequestWithPublicCtx;
  const context = {
    switchToHttp: () => ({ getRequest: () => request }),
  } as unknown as ExecutionContext;
  return { context, request };
}

async function expectHttpError(
  run: Promise<boolean>,
  status: number,
  code: string,
): Promise<void> {
  await expect(run).rejects.toThrow(HttpException);
  try {
    await run;
  } catch (error) {
    const exception = error as HttpException;
    expect(exception.getStatus()).toBe(status);
    expect(exception.getResponse()).toMatchObject({ code });
  }
}

// ---------------------------------------------------------------------------
// Tests
// ---------------------------------------------------------------------------

describe('PublicTokenGuard', () => {
  const token = mintPublicToken(TENANT_ID);

  it('rejects a malformed token with 401 before touching any tenant database', async () => {
    const { db } = createDbStub([]);
    const manager = makeManager(db);
    const guard = new PublicTokenGuard(manager);
    const { context } = makeContext({ authorization: 'Bearer pub_not-a-real-token' });

    await expectHttpError(guard.canActivate(context), 401, 'INVALID_PUBLIC_TOKEN');
    expect(manager.get).not.toHaveBeenCalled();
  });

  it('rejects a revoked token with 401', async () => {
    // The token-row lookup filters on status 'active', so a revoked token
    // resolves no row.
    const { db } = createDbStub([[]]);
    const guard = new PublicTokenGuard(makeManager(db));
    const { context } = makeContext({ authorization: `Bearer ${token}` });

    await expectHttpError(guard.canActivate(context), 401, 'INVALID_PUBLIC_TOKEN');
  });

  it('rejects a disabled widget with 403 WIDGET_DISABLED', async () => {
    const { db } = createDbStub([
      [makeTokenRow()],
      [makeAgentRow()],
      [makeWidgetConfig({ enabled: false })],
    ]);
    const guard = new PublicTokenGuard(makeManager(db));
    const { context } = makeContext({
      authorization: `Bearer ${token}`,
      origin: ALLOWED_ORIGIN,
    });

    await expectHttpError(guard.canActivate(context), 403, 'WIDGET_DISABLED');
  });

  it('rejects an origin outside the allowlist with 403 ORIGIN_NOT_ALLOWED', async () => {
    const { db } = createDbStub([
      [makeTokenRow()],
      [makeAgentRow()],
      [makeWidgetConfig()],
    ]);
    const guard = new PublicTokenGuard(makeManager(db));
    const { context, request } = makeContext({
      authorization: `Bearer ${token}`,
      origin: 'https://evil.example',
    });

    await expectHttpError(guard.canActivate(context), 403, 'ORIGIN_NOT_ALLOWED');
    expect(request.publicCtx).toBeUndefined();
  });

  it('passes an allowed origin, attaches publicCtx, and touches lastUsedAt', async () => {
    const { db, updates } = createDbStub([
      [makeTokenRow()],
      [makeAgentRow()],
      [makeWidgetConfig()],
    ]);
    const manager = makeManager(db);
    const guard = new PublicTokenGuard(manager);
    const { context, request } = makeContext({
      authorization: `Bearer ${token}`,
      origin: ALLOWED_ORIGIN,
    });

    await expect(guard.canActivate(context)).resolves.toBe(true);
    expect(manager.get).toHaveBeenCalledWith(TENANT_ID);
    expect(request.publicCtx).toMatchObject({
      tenantId: TENANT_ID,
      tokenId: TOKEN_ID,
      agent: { id: AGENT_ID },
      widgetConfig: { enabled: true },
    });
    expect(request.publicCtx?.db).toBe(db);

    // Fire-and-forget lastUsedAt refresh (lastUsedAt was null → stale).
    expect(updates).toHaveLength(1);
    expect(updates[0].set.lastUsedAt).toBeInstanceOf(Date);
  });

  it('skips the lastUsedAt refresh when it was updated within the last minute', async () => {
    const { db, updates } = createDbStub([
      [makeTokenRow({ lastUsedAt: new Date() })],
      [makeAgentRow()],
      [makeWidgetConfig()],
    ]);
    const guard = new PublicTokenGuard(makeManager(db));
    // No Origin header at all (server-to-server): allowed through.
    const { context } = makeContext({ queryToken: token });

    await expect(guard.canActivate(context)).resolves.toBe(true);
    expect(updates).toHaveLength(0);
  });
});
