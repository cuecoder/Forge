import type { GuardedFetchResult } from '@app/common';
import { envSchema, guardedFetch } from '@app/common';
import type { AppEnv, EnvService } from '@app/common';
import {
  MAX_RESPONSE_BYTES,
  MAX_TIMEOUT_MS,
  SECRET_MASK,
  ToolExecutorService,
  scrubSecrets,
  type ExecutableTool,
} from './http-executor.service';

jest.mock('@app/common', () => ({
  ...jest.requireActual('@app/common'),
  guardedFetch: jest.fn(),
}));

const guardedFetchMock = guardedFetch as jest.MockedFunction<
  typeof guardedFetch
>;

function makeEnvService(overrides: Partial<AppEnv> = {}): EnvService {
  const env = envSchema.parse({
    NODE_ENV: 'test',
    CONTROL_DATABASE_URL: 'postgres://localhost:5432/forge_control',
    TENANT_DB_ADMIN_URL: 'postgres://localhost:5432/postgres',
    JWT_SECRET: 'unit-test-jwt-secret-unit-test-jwt-secret',
    SECRETS_ENCRYPTION_KEY: 'a'.repeat(64),
  });
  return { env: { ...env, ...overrides } };
}

function makeTool(overrides: Partial<ExecutableTool> = {}): ExecutableTool {
  return {
    name: 'test_tool',
    description: 'A test tool.',
    method: 'GET',
    urlTemplate: 'https://api.example.com/items/{id}',
    headers: [],
    queryParams: [],
    bodyTemplate: null,
    authType: 'none',
    authConfig: null,
    inputFields: [
      { name: 'id', type: 'string', description: 'Item id.', required: true },
    ],
    responseMapping: null,
    timeoutMs: 10000,
    ...overrides,
  };
}

function lastFetchCall() {
  const call = guardedFetchMock.mock.calls[0];
  return { url: call[0], init: call[1] ?? {}, opts: call[2] ?? {} };
}

function jsonResponse(body: unknown, status = 200): GuardedFetchResult {
  return {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8' },
    body: JSON.stringify(body),
    truncated: false,
  };
}

describe('ToolExecutorService', () => {
  let service: ToolExecutorService;

  beforeEach(() => {
    guardedFetchMock.mockReset();
    guardedFetchMock.mockResolvedValue(jsonResponse({ ok: true }));
    service = new ToolExecutorService(makeEnvService());
  });

  it('renders the URL template with URI-encoded argument values', async () => {
    await service.execute({
      tool: makeTool(),
      args: { id: 'a b/c' },
      secrets: {},
    });
    expect(guardedFetchMock).toHaveBeenCalledWith(
      'https://api.example.com/items/a%20b%2Fc',
      expect.objectContaining({ method: 'GET' }),
      expect.objectContaining({ maxBytes: MAX_RESPONSE_BYTES }),
    );
  });

  it('appends rendered query params and static headers', async () => {
    await service.execute({
      tool: makeTool({
        urlTemplate: 'https://api.example.com/search',
        queryParams: [
          { name: 'q', value: '{id}' },
          { name: 'units', value: 'metric' },
        ],
        headers: [{ name: 'Accept', value: 'application/json' }],
      }),
      args: { id: 'a b' },
      secrets: {},
    });
    const { url, init } = lastFetchCall();
    expect(url).toBe('https://api.example.com/search?q=a+b&units=metric');
    expect(init.headers).toMatchObject({ Accept: 'application/json' });
  });

  describe('auth injection', () => {
    it('api_key in header', async () => {
      const result = await service.execute({
        tool: makeTool({
          authType: 'api_key',
          authConfig: { in: 'header', name: 'X-Api-Key' },
        }),
        args: { id: '1' },
        secrets: { api_key: 'sekret-value' },
      });
      const { init } = lastFetchCall();
      expect(init.headers).toMatchObject({ 'X-Api-Key': 'sekret-value' });
      expect(result.request.headers['X-Api-Key']).toBe(SECRET_MASK);
    });

    it('api_key in query', async () => {
      const result = await service.execute({
        tool: makeTool({
          authType: 'api_key',
          authConfig: { in: 'query', name: 'appid' },
        }),
        args: { id: '1' },
        secrets: { api_key: 'sekret-value' },
      });
      const { url } = lastFetchCall();
      expect(url).toContain('appid=sekret-value');
      expect(result.request.url).not.toContain('sekret-value');
      expect(result.request.url).toContain(SECRET_MASK);
    });

    it('bearer', async () => {
      const result = await service.execute({
        tool: makeTool({ authType: 'bearer' }),
        args: { id: '1' },
        secrets: { token: 'tok-123' },
      });
      const { init } = lastFetchCall();
      expect(init.headers).toMatchObject({ Authorization: 'Bearer tok-123' });
      expect(result.request.headers.Authorization).toBe(
        `Bearer ${SECRET_MASK}`,
      );
    });

    it('basic', async () => {
      const encoded = Buffer.from('user-1:pass-1').toString('base64');
      const result = await service.execute({
        tool: makeTool({ authType: 'basic' }),
        args: { id: '1' },
        secrets: { username: 'user-1', password: 'pass-1' },
      });
      const { init } = lastFetchCall();
      expect(init.headers).toMatchObject({
        Authorization: `Basic ${encoded}`,
      });
      expect(result.request.headers.Authorization).not.toContain(encoded);
      expect(result.request.headers.Authorization).not.toContain('user-1');
    });

    it('throws MISSING_SECRET when the auth secret is absent', async () => {
      await expect(
        service.execute({
          tool: makeTool({ authType: 'bearer' }),
          args: { id: '1' },
          secrets: {},
        }),
      ).rejects.toThrow(/^MISSING_SECRET/);
      expect(guardedFetchMock).not.toHaveBeenCalled();
    });
  });

  describe('body handling', () => {
    it('renders the body template and defaults content-type to JSON', async () => {
      await service.execute({
        tool: makeTool({
          method: 'POST',
          urlTemplate: 'https://api.example.com/messages',
          bodyTemplate: '{"text": "{id}"}',
        }),
        args: { id: 'hello' },
        secrets: {},
      });
      const { init } = lastFetchCall();
      expect(init.body).toBe('{"text": "hello"}');
      expect(init.headers).toMatchObject({
        'content-type': 'application/json',
      });
    });

    it('does not override an explicit content-type header', async () => {
      await service.execute({
        tool: makeTool({
          method: 'POST',
          urlTemplate: 'https://api.example.com/messages',
          bodyTemplate: 'text={id}',
          headers: [
            { name: 'Content-Type', value: 'application/x-www-form-urlencoded' },
          ],
        }),
        args: { id: 'x' },
        secrets: {},
      });
      const { init } = lastFetchCall();
      expect(init.headers).toMatchObject({
        'Content-Type': 'application/x-www-form-urlencoded',
      });
      expect(init.headers).not.toHaveProperty('content-type');
    });

    it('sends no body for GET requests', async () => {
      await service.execute({
        tool: makeTool({ bodyTemplate: '{"ignored": true}' }),
        args: { id: '1' },
        secrets: {},
      });
      const { init } = lastFetchCall();
      expect(init.body).toBeUndefined();
    });
  });

  describe('secrets in templates', () => {
    it('substitutes whole-URL secrets and masks them in the preview', async () => {
      const result = await service.execute({
        tool: makeTool({
          method: 'POST',
          urlTemplate: '{{secret:webhook_url}}',
          bodyTemplate: '{"text": "{id}"}',
          inputFields: [
            { name: 'id', type: 'string', description: 'Text.', required: true },
          ],
        }),
        args: { id: 'hi' },
        secrets: { webhook_url: 'https://hooks.example.com/T000/B000' },
      });
      const { url } = lastFetchCall();
      expect(url).toBe('https://hooks.example.com/T000/B000');
      expect(result.request.url).not.toContain('T000');
      expect(result.request.url).toContain(SECRET_MASK);
    });
  });

  describe('response handling', () => {
    it('parses JSON bodies and applies the response mapping', async () => {
      guardedFetchMock.mockResolvedValue(
        jsonResponse({ items: [{ id: 1 }], total: 1 }),
      );
      const result = await service.execute({
        tool: makeTool({ responseMapping: '$.items' }),
        args: { id: '1' },
        secrets: {},
      });
      expect(result.rawBody).toEqual({ items: [{ id: 1 }], total: 1 });
      expect(result.mappedResult).toEqual([{ id: 1 }]);
      expect(result.status).toBe(200);
      expect(result.durationMs).toBeGreaterThanOrEqual(0);
    });

    it('returns raw text for non-JSON content types', async () => {
      guardedFetchMock.mockResolvedValue({
        status: 200,
        headers: { 'content-type': 'text/plain' },
        body: 'ok',
        truncated: false,
      });
      const result = await service.execute({
        tool: makeTool(),
        args: { id: '1' },
        secrets: {},
      });
      expect(result.rawBody).toBe('ok');
    });
  });

  describe('limits and egress', () => {
    it('caps the timeout at 30s and passes the allowlist from env', async () => {
      service = new ToolExecutorService(
        makeEnvService({
          TOOL_EGRESS_ALLOWLIST: ' api.example.com, foo.dev ,',
        }),
      );
      await service.execute({
        tool: makeTool({ timeoutMs: 120000 }),
        args: { id: '1' },
        secrets: {},
      });
      const { opts } = lastFetchCall();
      expect(opts).toEqual({
        timeoutMs: MAX_TIMEOUT_MS,
        maxBytes: MAX_RESPONSE_BYTES,
        allowlist: ['api.example.com', 'foo.dev'],
      });
    });
  });

  describe('error scrubbing', () => {
    it('scrubs secret values from thrown errors', async () => {
      guardedFetchMock.mockRejectedValue(
        new Error(
          'connect failed for https://api.example.com/items/1?appid=sekret-value',
        ),
      );
      const error = await service
        .execute({
          tool: makeTool({
            authType: 'api_key',
            authConfig: { in: 'query', name: 'appid' },
          }),
          args: { id: '1' },
          secrets: { api_key: 'sekret-value' },
        })
        .then(
          () => {
            throw new Error('expected execute to reject');
          },
          (cause: unknown) => cause as Error,
        );
      expect(error).toBeInstanceOf(Error);
      expect(error.message).not.toContain('sekret-value');
      expect(error.message).toContain(SECRET_MASK);
    });

    it('rejects invalid arguments before any request is made', async () => {
      await expect(
        service.execute({ tool: makeTool(), args: {}, secrets: {} }),
      ).rejects.toThrow(/^INVALID_ARGS/);
      expect(guardedFetchMock).not.toHaveBeenCalled();
    });
  });
});

describe('scrubSecrets', () => {
  it('masks raw and URI-encoded secret values', () => {
    expect(
      scrubSecrets('key=a b&raw=a%20b', { api_key: 'a b' }),
    ).toBe(`key=${SECRET_MASK}&raw=${SECRET_MASK}`);
  });

  it('masks basic-auth credential encodings', () => {
    const encoded = Buffer.from('u:p').toString('base64');
    expect(
      scrubSecrets(`Authorization: Basic ${encoded}`, {
        username: 'u',
        password: 'p',
      }),
    ).not.toContain(encoded);
  });

  it('ignores empty secret values', () => {
    expect(scrubSecrets('unchanged', { empty: '' })).toBe('unchanged');
  });
});
