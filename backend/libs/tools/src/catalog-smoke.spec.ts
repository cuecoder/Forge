import { ConnectorTemplateSchema } from '@forge/contracts';
import { envSchema, guardedFetch } from '@app/common';
import type { AppEnv, EnvService } from '@app/common';
import { CONNECTOR_TEMPLATES } from './connector-catalog';
import { ToolExecutorService } from './http-executor.service';
import { ToolCompilerService } from './tool-compiler.service';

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

describe('connector catalog', () => {
  it.each(CONNECTOR_TEMPLATES.map((t) => [t.slug, t] as const))(
    'template %s matches the contract schema',
    (_slug, template) => {
      expect(() => ConnectorTemplateSchema.parse(template)).not.toThrow();
    },
  );
});

describe('compiled template execution', () => {
  it('executes the github template through the compiler', async () => {
    guardedFetchMock.mockResolvedValue({
      status: 200,
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ items: [{ number: 7 }], total_count: 1 }),
      truncated: false,
    });
    const template = CONNECTOR_TEMPLATES.find(
      (t) => t.slug === 'github-search-issues',
    )!;
    const compiler = new ToolCompilerService(
      new ToolExecutorService(makeEnvService()),
    );
    const compiled = compiler.compile({
      tool: {
        ...template.tool,
        authType: template.tool.auth.type,
        authConfig: null,
      },
      getSecrets: () => Promise.resolve({ token: 'gh-token' }),
    });
    expect(compiled.name).toBe('github_search_issues');
    const output = await compiled.aiTool.execute!(
      { query: 'is:open label:bug' },
      { toolCallId: 't1', messages: [] },
    );
    expect(output).toEqual([{ number: 7 }]);
    const [url, init] = guardedFetchMock.mock.calls[0];
    expect(url).toBe(
      'https://api.github.com/search/issues?q=is%3Aopen+label%3Abug',
    );
    expect(init?.headers).toMatchObject({ Authorization: 'Bearer gh-token' });
  });

  it('returns an error payload instead of throwing', async () => {
    guardedFetchMock.mockRejectedValue(new Error('boom'));
    const compiler = new ToolCompilerService(
      new ToolExecutorService(makeEnvService()),
    );
    const compiled = compiler.compile({
      tool: {
        name: 'x',
        description: 'x',
        method: 'GET',
        urlTemplate: 'https://example.com',
        headers: [],
        queryParams: [],
        bodyTemplate: null,
        authType: 'none',
        authConfig: null,
        inputFields: [],
        responseMapping: null,
        timeoutMs: 1000,
      },
      getSecrets: () => Promise.resolve({}),
    });
    const output = await compiled.aiTool.execute!(
      {},
      { toolCallId: 't1', messages: [] },
    );
    expect(output).toEqual({ error: 'boom' });
  });
});
