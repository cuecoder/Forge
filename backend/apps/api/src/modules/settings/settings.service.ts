import { Injectable } from '@nestjs/common';
import { generateText } from 'ai';
import {
  LlmProvider,
  LlmProviderSchema,
  LlmProviderSetting,
  LlmSettings,
  LlmTestResponse,
  UpdateLlmSettingsRequest,
} from '@forge/contracts';
import { CryptoService, EnvService } from '@app/common';
import { ControlDbService, llmProviderConfigs, platformSettings } from '@app/db';
import type { LlmProviderConfigRow, NewLlmProviderConfigRow } from '@app/db';
import { ProviderRegistryService } from '@app/llm';
import type { ChatProviderId, EmbeddingProviderId, ProviderCredentials } from '@app/llm';

/** Decrypted per-provider credentials keyed by provider id. */
export type LlmCredentialsMap = Partial<Record<LlmProvider, ProviderCredentials>>;

/** Effective platform-wide LLM defaults (stored settings with env fallback). */
export interface LlmDefaults {
  chatProvider: ChatProviderId;
  chatModel: string;
  embeddingProvider: EmbeddingProviderId;
  embeddingModel: string;
  embeddingDim: number;
}

const SETTING_KEYS = {
  defaultChatProvider: 'llm.defaultChatProvider',
  defaultChatModel: 'llm.defaultChatModel',
  embeddingProvider: 'llm.embeddingProvider',
  embeddingModel: 'llm.embeddingModel',
  embeddingDim: 'llm.embeddingDim',
} as const;

/** How long decrypted credentials/defaults are cached for the chat pipeline. */
const SNAPSHOT_TTL_MS = 30_000;

/** Connection test budget and response cap. */
const TEST_TIMEOUT_MS = 8_000;
const TEST_MAX_OUTPUT_TOKENS = 8;

/**
 * All contract providers currently support chat; the set exists so an
 * embedding-only provider added later automatically falls back to an
 * `embed(['ping'])` connection test instead of a chat completion.
 */
const CHAT_CAPABLE_PROVIDERS: ReadonlySet<LlmProvider> = new Set([
  'anthropic',
  'openai',
  'ollama',
]);

/** Shown when a stored key cannot be decrypted (e.g. rotated master key). */
const FALLBACK_MASK = '••••••••';

interface SettingsSnapshot {
  loadedAt: number;
  credentials: LlmCredentialsMap;
  defaults: LlmDefaults;
  providerRows: LlmProviderConfigRow[];
}

/**
 * Platform LLM settings: provider credentials (encrypted at rest in
 * `llm_provider_configs`) plus chat/embedding defaults (`platform_settings`
 * keys, falling back to environment variables when unset). Exposes decrypted
 * credentials and effective defaults to the chat pipeline via
 * {@link getCredentials} / {@link getDefaults} with a short-lived cache.
 */
@Injectable()
export class LlmSettingsService {
  private snapshot: SettingsSnapshot | null = null;

  constructor(
    private readonly controlDb: ControlDbService,
    private readonly crypto: CryptoService,
    private readonly envService: EnvService,
    private readonly providerRegistry: ProviderRegistryService,
  ) {}

  /** Masked settings view for the admin UI. Never returns key material. */
  async getSettings(): Promise<LlmSettings> {
    const snapshot = await this.loadSnapshot();
    const rowsByProvider = new Map(
      snapshot.providerRows.map((row) => [row.provider, row]),
    );
    const providers = LlmProviderSchema.options.map((provider) =>
      this.toProviderSetting(provider, rowsByProvider.get(provider)),
    );
    const { defaults } = snapshot;
    return {
      defaultChatProvider: defaults.chatProvider as LlmProvider,
      defaultChatModel: defaults.chatModel,
      embeddingProvider: defaults.embeddingProvider as LlmProvider,
      embeddingModel: defaults.embeddingModel,
      embeddingDim: defaults.embeddingDim,
      providers,
    };
  }

  /**
   * Upserts provider rows and default keys, then returns the fresh settings.
   *
   * Embedding model/provider changes are intentionally NOT rejected even
   * though existing knowledge bases keep their original vectors: verifying
   * whether any tenant already has embedded chunks would require connecting
   * to every tenant database on each save. The new embedding configuration
   * only applies to knowledge ingested after the change (documents pick it
   * up on re-ingestion); previously embedded chunks keep the model and
   * dimension they were created with. The contracts response carries no
   * warning/message field, so this behaviour is documented here rather than
   * surfaced in the payload.
   */
  async updateSettings(request: UpdateLlmSettingsRequest): Promise<LlmSettings> {
    for (const entry of request.providers ?? []) {
      await this.upsertProvider(entry);
    }

    const defaultsPatch: Array<[string, unknown]> = [];
    if (request.defaultChatProvider !== undefined) {
      defaultsPatch.push([
        SETTING_KEYS.defaultChatProvider,
        request.defaultChatProvider,
      ]);
    }
    if (request.defaultChatModel !== undefined) {
      defaultsPatch.push([SETTING_KEYS.defaultChatModel, request.defaultChatModel]);
    }
    if (request.embeddingProvider !== undefined) {
      defaultsPatch.push([
        SETTING_KEYS.embeddingProvider,
        request.embeddingProvider,
      ]);
    }
    if (request.embeddingModel !== undefined) {
      defaultsPatch.push([SETTING_KEYS.embeddingModel, request.embeddingModel]);
    }
    for (const [key, value] of defaultsPatch) {
      await this.upsertPlatformSetting(key, value);
    }

    this.snapshot = null;
    return this.getSettings();
  }

  /**
   * Fires a minimal request at the provider using the stored (decrypted)
   * credentials. Failures are reported in-band as `{ ok: false, message }`
   * so the endpoint always answers 200.
   */
  async testProvider(provider: LlmProvider): Promise<LlmTestResponse> {
    const startedAt = Date.now();
    try {
      const [credentials, defaults] = await Promise.all([
        this.getCredentials(),
        this.getDefaults(),
      ]);
      if (CHAT_CAPABLE_PROVIDERS.has(provider)) {
        const resolved = this.providerRegistry.resolveChatModel({
          provider,
          model: provider === defaults.chatProvider ? defaults.chatModel : undefined,
          credentials,
        });
        await generateText({
          model: resolved.model,
          prompt: 'ping',
          maxOutputTokens: TEST_MAX_OUTPUT_TOKENS,
          abortSignal: AbortSignal.timeout(TEST_TIMEOUT_MS),
        });
      } else {
        const client = this.providerRegistry.resolveEmbedding({
          provider,
          credentials,
        });
        await withTimeout(client.embed(['ping']), TEST_TIMEOUT_MS);
      }
      return { ok: true, latencyMs: Date.now() - startedAt };
    } catch (error) {
      return {
        ok: false,
        latencyMs: Date.now() - startedAt,
        message: errorMessage(error),
      };
    }
  }

  /**
   * Decrypted per-provider credentials for the chat pipeline, cached for
   * {@link SNAPSHOT_TTL_MS}. Only stored values are returned — environment
   * fallback happens inside {@link ProviderRegistryService}. Rows whose key
   * cannot be decrypted are omitted so a rotated master key degrades to the
   * environment configuration instead of failing every request.
   */
  async getCredentials(): Promise<LlmCredentialsMap> {
    return (await this.loadSnapshot(true)).credentials;
  }

  /** Effective chat/embedding defaults, cached for {@link SNAPSHOT_TTL_MS}. */
  async getDefaults(): Promise<LlmDefaults> {
    return (await this.loadSnapshot(true)).defaults;
  }

  private async upsertProvider(
    entry: NonNullable<UpdateLlmSettingsRequest['providers']>[number],
  ): Promise<void> {
    const now = new Date();
    // Absent fields keep their stored value; an explicit empty string clears
    // the API key / base URL.
    const set: Partial<NewLlmProviderConfigRow> = { updatedAt: now };
    if (entry.apiKey !== undefined) {
      set.apiKeyEncrypted =
        entry.apiKey === '' ? null : this.crypto.encrypt(entry.apiKey);
    }
    if (entry.baseUrl !== undefined) {
      set.baseUrl = entry.baseUrl === '' ? null : entry.baseUrl;
    }
    if (entry.enabled !== undefined) {
      set.enabled = entry.enabled;
    }
    await this.controlDb.db
      .insert(llmProviderConfigs)
      .values({
        provider: entry.provider,
        apiKeyEncrypted: entry.apiKey ? this.crypto.encrypt(entry.apiKey) : null,
        baseUrl: entry.baseUrl ? entry.baseUrl : null,
        enabled: entry.enabled ?? true,
        updatedAt: now,
      })
      .onConflictDoUpdate({ target: llmProviderConfigs.provider, set });
  }

  private async upsertPlatformSetting(key: string, value: unknown): Promise<void> {
    await this.controlDb.db
      .insert(platformSettings)
      .values({ key, value })
      .onConflictDoUpdate({
        target: platformSettings.key,
        set: { value, updatedAt: new Date() },
      });
  }

  private async loadSnapshot(useCache = false): Promise<SettingsSnapshot> {
    if (
      useCache &&
      this.snapshot &&
      Date.now() - this.snapshot.loadedAt < SNAPSHOT_TTL_MS
    ) {
      return this.snapshot;
    }
    const [providerRows, settingRows] = await Promise.all([
      this.controlDb.db.select().from(llmProviderConfigs),
      this.controlDb.db.select().from(platformSettings),
    ]);
    const settingsMap = new Map<string, unknown>(
      settingRows.map((row) => [row.key, row.value]),
    );
    const snapshot: SettingsSnapshot = {
      loadedAt: Date.now(),
      providerRows,
      credentials: this.buildCredentials(providerRows),
      defaults: this.buildDefaults(settingsMap),
    };
    this.snapshot = snapshot;
    return snapshot;
  }

  private buildCredentials(rows: LlmProviderConfigRow[]): LlmCredentialsMap {
    const credentials: LlmCredentialsMap = {};
    for (const row of rows) {
      const provider = parseProvider(row.provider);
      if (!provider) {
        continue;
      }
      const entry: ProviderCredentials = {};
      if (row.apiKeyEncrypted) {
        const apiKey = this.safeDecrypt(row.apiKeyEncrypted);
        if (apiKey === null) {
          continue;
        }
        entry.apiKey = apiKey;
      }
      if (row.baseUrl) {
        entry.baseUrl = row.baseUrl;
      }
      if (entry.apiKey !== undefined || entry.baseUrl !== undefined) {
        credentials[provider] = entry;
      }
    }
    return credentials;
  }

  private buildDefaults(settingsMap: Map<string, unknown>): LlmDefaults {
    const env = this.envService.env;
    return {
      chatProvider:
        parseProvider(settingsMap.get(SETTING_KEYS.defaultChatProvider)) ??
        env.LLM_DEFAULT_PROVIDER,
      chatModel:
        parseNonEmptyString(settingsMap.get(SETTING_KEYS.defaultChatModel)) ??
        env.LLM_DEFAULT_CHAT_MODEL,
      embeddingProvider: (parseProvider(
        settingsMap.get(SETTING_KEYS.embeddingProvider),
      ) ?? env.EMBEDDING_PROVIDER) as EmbeddingProviderId,
      embeddingModel:
        parseNonEmptyString(settingsMap.get(SETTING_KEYS.embeddingModel)) ??
        env.EMBEDDING_MODEL,
      embeddingDim:
        parseInteger(settingsMap.get(SETTING_KEYS.embeddingDim)) ??
        env.EMBEDDING_DIM,
    };
  }

  private toProviderSetting(
    provider: LlmProvider,
    row: LlmProviderConfigRow | undefined,
  ): LlmProviderSetting {
    const envCredentials = this.envCredentials(provider);
    let hasApiKey = false;
    let apiKeyMasked: string | null = null;
    if (row?.apiKeyEncrypted) {
      hasApiKey = true;
      const decrypted = this.safeDecrypt(row.apiKeyEncrypted);
      apiKeyMasked = decrypted === null ? FALLBACK_MASK : this.crypto.mask(decrypted);
    } else if (envCredentials.apiKey) {
      // No stored key, but the environment provides one: surface it (masked)
      // so the UI reflects the configuration requests will actually use.
      hasApiKey = true;
      apiKeyMasked = this.crypto.mask(envCredentials.apiKey);
    }
    return {
      provider,
      enabled: row?.enabled ?? true,
      baseUrl: row?.baseUrl ?? envCredentials.baseUrl ?? null,
      apiKeyMasked,
      hasApiKey,
    };
  }

  private envCredentials(provider: LlmProvider): ProviderCredentials {
    const env = this.envService.env;
    switch (provider) {
      case 'anthropic':
        return { apiKey: env.ANTHROPIC_API_KEY };
      case 'openai':
        return { apiKey: env.OPENAI_API_KEY };
      case 'ollama':
        return { baseUrl: env.OLLAMA_BASE_URL };
    }
  }

  private safeDecrypt(payload: string): string | null {
    try {
      return this.crypto.decrypt(payload);
    } catch {
      return null;
    }
  }
}

function parseProvider(value: unknown): LlmProvider | undefined {
  const result = LlmProviderSchema.safeParse(value);
  return result.success ? result.data : undefined;
}

function parseNonEmptyString(value: unknown): string | undefined {
  return typeof value === 'string' && value.trim().length > 0
    ? value
    : undefined;
}

function parseInteger(value: unknown): number | undefined {
  return typeof value === 'number' && Number.isInteger(value)
    ? value
    : undefined;
}

function errorMessage(error: unknown): string {
  if (error instanceof Error) {
    return error.name === 'TimeoutError'
      ? `Provider did not answer within ${TEST_TIMEOUT_MS / 1000}s`
      : error.message;
  }
  return String(error);
}

async function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T> {
  let timer: NodeJS.Timeout | undefined;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(
      () => reject(new Error(`Provider did not answer within ${ms / 1000}s`)),
      ms,
    );
    timer.unref?.();
  });
  try {
    return await Promise.race([promise, timeout]);
  } finally {
    clearTimeout(timer);
    // Swallow late rejections from the losing branch of the race.
    void promise.catch(() => undefined);
  }
}
