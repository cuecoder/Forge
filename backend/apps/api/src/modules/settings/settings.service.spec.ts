import { CryptoService, envSchema } from '@app/common';
import type { EnvService } from '@app/common';
import { llmProviderConfigs } from '@app/db';
import type {
  ControlDbService,
  LlmProviderConfigRow,
  PlatformSettingRow,
} from '@app/db';
import type { ProviderRegistryService } from '@app/llm';
import { LlmSettingsService } from './settings.service';

function makeEnvService(): EnvService {
  const env = envSchema.parse({
    NODE_ENV: 'test',
    CONTROL_DATABASE_URL: 'postgres://localhost:5432/forge_control',
    TENANT_DB_ADMIN_URL: 'postgres://localhost:5432/postgres',
    JWT_SECRET: 'unit-test-jwt-secret-unit-test-jwt-secret',
    SECRETS_ENCRYPTION_KEY: 'a'.repeat(64),
  });
  return { env };
}

interface FakeControlDb {
  service: ControlDbService;
  providerRows: LlmProviderConfigRow[];
  settingRows: PlatformSettingRow[];
}

/**
 * Minimal in-memory stand-in for the drizzle surface the service uses:
 * `select().from(table)` and
 * `insert(table).values(v).onConflictDoUpdate({ target, set })`.
 */
function createFakeControlDb(): FakeControlDb {
  const providerRows: LlmProviderConfigRow[] = [];
  const settingRows: PlatformSettingRow[] = [];

  const db = {
    select: () => ({
      from: (table: unknown): Promise<unknown[]> =>
        Promise.resolve(
          table === llmProviderConfigs
            ? providerRows.map((row) => ({ ...row }))
            : settingRows.map((row) => ({ ...row })),
        ),
    }),
    insert: (table: unknown) => ({
      values: (values: Record<string, unknown>) => ({
        onConflictDoUpdate: (config: {
          set: Record<string, unknown>;
        }): Promise<void> => {
          if (table === llmProviderConfigs) {
            const existing = providerRows.find(
              (row) => row.provider === values.provider,
            );
            if (existing) {
              Object.assign(existing, config.set);
            } else {
              providerRows.push({
                id: `row-${providerRows.length + 1}`,
                provider: values.provider,
                apiKeyEncrypted: values.apiKeyEncrypted ?? null,
                baseUrl: values.baseUrl ?? null,
                enabled: values.enabled ?? true,
                createdAt: new Date(),
                updatedAt: new Date(),
              } as LlmProviderConfigRow);
            }
          } else {
            const existing = settingRows.find((row) => row.key === values.key);
            if (existing) {
              Object.assign(existing, config.set);
            } else {
              settingRows.push({
                key: values.key,
                value: values.value,
                updatedAt: new Date(),
              } as PlatformSettingRow);
            }
          }
          return Promise.resolve();
        },
      }),
    }),
  };

  return {
    service: { db } as unknown as ControlDbService,
    providerRows,
    settingRows,
  };
}

function makeService() {
  const envService = makeEnvService();
  const crypto = new CryptoService(envService);
  const fakeDb = createFakeControlDb();
  const registry = {} as unknown as ProviderRegistryService;
  const service = new LlmSettingsService(
    fakeDb.service,
    crypto,
    envService,
    registry,
  );
  return {
    service,
    crypto,
    envService,
    providerRows: fakeDb.providerRows,
    settingRows: fakeDb.settingRows,
  };
}

function seedProviderRow(
  fake: { providerRows: LlmProviderConfigRow[] },
  crypto: CryptoService,
  provider: string,
  apiKey: string,
): void {
  fake.providerRows.push({
    id: `seed-${provider}`,
    provider,
    apiKeyEncrypted: crypto.encrypt(apiKey),
    baseUrl: null,
    enabled: true,
    createdAt: new Date(),
    updatedAt: new Date(),
  });
}

describe('LlmSettingsService', () => {
  it('returns masked provider settings and never leaks key material', async () => {
    const { service, crypto, providerRows } = makeService();
    const apiKey = 'sk-test-super-secret-abcd1234';
    seedProviderRow({ providerRows }, crypto, 'anthropic', apiKey);

    const settings = await service.getSettings();
    const anthropic = settings.providers.find(
      (entry) => entry.provider === 'anthropic',
    );

    expect(anthropic).toBeDefined();
    expect(anthropic?.hasApiKey).toBe(true);
    expect(anthropic?.apiKeyMasked).toBe('••••1234');

    const serialized = JSON.stringify(settings);
    expect(serialized).not.toContain(apiKey);
    expect(serialized).not.toContain(providerRows[0].apiKeyEncrypted);
  });

  it('keeps the stored key when an update omits apiKey and replaces it when present', async () => {
    const { service, crypto, providerRows } = makeService();
    const originalKey = 'sk-test-original-key-11112222';
    seedProviderRow({ providerRows }, crypto, 'anthropic', originalKey);

    await service.updateSettings({
      providers: [
        { provider: 'anthropic', baseUrl: 'https://proxy.example.com', enabled: false },
      ],
    });

    const row = providerRows.find((entry) => entry.provider === 'anthropic');
    expect(row?.baseUrl).toBe('https://proxy.example.com');
    expect(row?.enabled).toBe(false);
    expect(crypto.decrypt(row?.apiKeyEncrypted ?? '')).toBe(originalKey);

    const credentials = await service.getCredentials();
    expect(credentials.anthropic?.apiKey).toBe(originalKey);

    const replacementKey = 'sk-test-replacement-key-33334444';
    await service.updateSettings({
      providers: [{ provider: 'anthropic', apiKey: replacementKey }],
    });
    const updated = providerRows.find((entry) => entry.provider === 'anthropic');
    expect(crypto.decrypt(updated?.apiKeyEncrypted ?? '')).toBe(replacementKey);
    // Fields omitted in the second update are untouched.
    expect(updated?.baseUrl).toBe('https://proxy.example.com');
    expect(updated?.enabled).toBe(false);
  });

  it('falls back to environment defaults when no settings rows exist', async () => {
    const { service, envService } = makeService();
    const env = envService.env;

    const settings = await service.getSettings();
    expect(settings.defaultChatProvider).toBe(env.LLM_DEFAULT_PROVIDER);
    expect(settings.defaultChatModel).toBe(env.LLM_DEFAULT_CHAT_MODEL);
    expect(settings.embeddingProvider).toBe(env.EMBEDDING_PROVIDER);
    expect(settings.embeddingModel).toBe(env.EMBEDDING_MODEL);
    expect(settings.embeddingDim).toBe(env.EMBEDDING_DIM);

    const defaults = await service.getDefaults();
    expect(defaults.chatProvider).toBe(env.LLM_DEFAULT_PROVIDER);
    expect(defaults.embeddingDim).toBe(env.EMBEDDING_DIM);
  });

  it('prefers stored platform settings over environment defaults', async () => {
    const { service, settingRows } = makeService();
    settingRows.push({
      key: 'llm.defaultChatModel',
      value: 'custom-chat-model',
      updatedAt: new Date(),
    });
    settingRows.push({
      key: 'llm.embeddingDim',
      value: 768,
      updatedAt: new Date(),
    });

    const settings = await service.getSettings();
    expect(settings.defaultChatModel).toBe('custom-chat-model');
    expect(settings.embeddingDim).toBe(768);
  });

  it('persists updated defaults to platform settings', async () => {
    const { service, settingRows } = makeService();

    const settings = await service.updateSettings({
      defaultChatProvider: 'openai',
      defaultChatModel: 'gpt-test-model',
    });

    expect(settings.defaultChatProvider).toBe('openai');
    expect(settings.defaultChatModel).toBe('gpt-test-model');
    expect(
      settingRows.find((row) => row.key === 'llm.defaultChatProvider')?.value,
    ).toBe('openai');
    expect(
      settingRows.find((row) => row.key === 'llm.defaultChatModel')?.value,
    ).toBe('gpt-test-model');
  });
});
