import { streamText } from 'ai';
import { envSchema } from '@app/common';
import type { AppEnv, EnvService } from '@app/common';
import {
  createFakeChatModel,
  createFakeEmbeddingClient,
  FAKE_ECHO_MAX_CHARS,
  FAKE_RESPONSE_PREFIX,
} from './adapters/fake.adapter';
import { LlmProviderNotConfiguredError } from './interfaces';
import { ProviderRegistryService } from './provider-registry.service';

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

describe('fake chat model', () => {
  it('streams a deterministic response echoing the last user message', async () => {
    const result = streamText({
      model: createFakeChatModel(),
      prompt: 'Hello world',
    });
    const chunks: string[] = [];
    for await (const chunk of result.textStream) {
      chunks.push(chunk);
    }
    expect(chunks.length).toBeGreaterThan(1);
    expect(chunks.join('')).toBe(`${FAKE_RESPONSE_PREFIX}Hello world`);
  });

  it('produces identical output across runs and reports usage', async () => {
    const run = async () => {
      const result = streamText({
        model: createFakeChatModel(),
        prompt: 'Same input, same output',
      });
      return { text: await result.text, usage: await result.usage };
    };
    const first = await run();
    const second = await run();
    expect(first.text).toBe(second.text);
    expect(first.usage.inputTokens).toBeGreaterThan(0);
    expect(first.usage.outputTokens).toBeGreaterThan(0);
    expect(first.usage).toEqual(second.usage);
  });

  it('truncates the echoed message', async () => {
    const long = 'x'.repeat(FAKE_ECHO_MAX_CHARS + 100);
    const result = streamText({ model: createFakeChatModel(), prompt: long });
    expect(await result.text).toBe(
      FAKE_RESPONSE_PREFIX + 'x'.repeat(FAKE_ECHO_MAX_CHARS),
    );
  });
});

describe('fake embeddings', () => {
  it('is deterministic with the requested dimension and unit norm', async () => {
    const client = createFakeEmbeddingClient({ dim: 64 });
    const [first] = await client.embed(['hello world']);
    const [second] = await client.embed(['hello world']);
    expect(first).toEqual(second);
    expect(first).toHaveLength(64);
    const norm = Math.sqrt(first.reduce((sum, v) => sum + v * v, 0));
    expect(norm).toBeCloseTo(1, 6);
  });

  it('gives different texts different vectors and preserves order', async () => {
    const client = createFakeEmbeddingClient({ dim: 32 });
    const batch = await client.embed(['alpha', 'beta', 'alpha']);
    expect(batch).toHaveLength(3);
    expect(batch[0]).toEqual(batch[2]);
    expect(batch[0]).not.toEqual(batch[1]);
    const [alone] = await client.embed(['beta']);
    expect(alone).toEqual(batch[1]);
  });

  it('returns an empty result for empty input', async () => {
    const client = createFakeEmbeddingClient({ dim: 8 });
    await expect(client.embed([])).resolves.toEqual([]);
  });
});

describe('ProviderRegistryService', () => {
  it('defaults to the fake provider in the test environment', async () => {
    const registry = new ProviderRegistryService(makeEnvService());
    const resolved = registry.resolveChatModel();
    expect(resolved.provider).toBe('fake');
    expect(resolved.modelId).toBe('fake-chat');
    const result = streamText({ model: resolved.model, prompt: 'ping' });
    expect(await result.text).toBe(`${FAKE_RESPONSE_PREFIX}ping`);
  });

  it('uses env defaults outside tests', () => {
    const registry = new ProviderRegistryService(
      makeEnvService({
        NODE_ENV: 'development',
        ANTHROPIC_API_KEY: 'test-anthropic-key',
      }),
    );
    const resolved = registry.resolveChatModel();
    expect(resolved.provider).toBe('anthropic');
    expect(resolved.modelId).toBe('claude-opus-4-8');
    expect(typeof resolved.model).toBe('object');
  });

  it('honors provider and model overrides', () => {
    const registry = new ProviderRegistryService(makeEnvService());
    const resolved = registry.resolveChatModel({
      provider: 'openai',
      model: 'gpt-4o-mini',
      credentials: { openai: { apiKey: 'override-key' } },
    });
    expect(resolved.provider).toBe('openai');
    expect(resolved.modelId).toBe('gpt-4o-mini');
  });

  it('falls back to the per-provider default chat model', () => {
    const registry = new ProviderRegistryService(makeEnvService());
    const resolved = registry.resolveChatModel({
      provider: 'openai',
      credentials: { openai: { apiKey: 'override-key' } },
    });
    expect(resolved.modelId).toBe('gpt-4o');
  });

  it('resolves ollama without an API key', () => {
    const registry = new ProviderRegistryService(makeEnvService());
    const resolved = registry.resolveChatModel({ provider: 'ollama' });
    expect(resolved.provider).toBe('ollama');
    expect(resolved.modelId).toBe('llama3.1');
  });

  it('throws a coded error when the API key is missing', () => {
    const registry = new ProviderRegistryService(makeEnvService());
    let caught: unknown;
    try {
      registry.resolveChatModel({ provider: 'openai' });
    } catch (error) {
      caught = error;
    }
    expect(caught).toBeInstanceOf(LlmProviderNotConfiguredError);
    expect((caught as LlmProviderNotConfiguredError).code).toBe(
      'LLM_PROVIDER_NOT_CONFIGURED',
    );
  });

  it('prefers supplied credentials over env keys', () => {
    const registry = new ProviderRegistryService(makeEnvService());
    expect(() =>
      registry.resolveChatModel({
        provider: 'anthropic',
        credentials: { anthropic: { apiKey: 'from-settings' } },
      }),
    ).not.toThrow();
  });

  it('rejects unknown providers', () => {
    const registry = new ProviderRegistryService(makeEnvService());
    expect(() => registry.resolveChatModel({ provider: 'nope' })).toThrow(
      /Unknown LLM provider/,
    );
  });

  it('defaults embeddings to fake in the test environment', async () => {
    const registry = new ProviderRegistryService(makeEnvService());
    const client = registry.resolveEmbedding();
    expect(client.provider).toBe('fake');
    expect(client.modelId).toBe('fake-embedding');
    expect(client.dim).toBe(1536);
    const [vector] = await client.embed(['probe']);
    expect(vector).toHaveLength(1536);
  });

  it('honors embedding dim and provider overrides', async () => {
    const registry = new ProviderRegistryService(makeEnvService());
    const client = registry.resolveEmbedding({ provider: 'fake', dim: 32 });
    expect(client.dim).toBe(32);
    const [vector] = await client.embed(['probe']);
    expect(vector).toHaveLength(32);
  });

  it('requires an API key for openai embeddings', () => {
    const registry = new ProviderRegistryService(makeEnvService());
    let caught: unknown;
    try {
      registry.resolveEmbedding({ provider: 'openai' });
    } catch (error) {
      caught = error;
    }
    expect(caught).toBeInstanceOf(LlmProviderNotConfiguredError);
  });

  it('caches embedding clients per provider, credentials, and model', () => {
    const registry = new ProviderRegistryService(makeEnvService());
    const first = registry.resolveEmbedding({ provider: 'fake' });
    const second = registry.resolveEmbedding({ provider: 'fake' });
    expect(second).toBe(first);
    const other = registry.resolveEmbedding({ provider: 'fake', dim: 8 });
    expect(other).not.toBe(first);
  });
});
