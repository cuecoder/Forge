import { createHash } from 'node:crypto';
import { simulateReadableStream } from 'ai';
import type { LanguageModel } from 'ai';
import type { EmbeddingClient } from '../interfaces';

export const FAKE_DEFAULT_CHAT_MODEL = 'fake-chat';
export const FAKE_DEFAULT_EMBEDDING_MODEL = 'fake-embedding';
export const FAKE_RESPONSE_PREFIX =
  'This is a deterministic response from the fake provider. You said: ';
/** The echoed user message is truncated to this many characters. */
export const FAKE_ECHO_MAX_CHARS = 200;

const STREAM_TEXT_CHUNK_SIZE = 24;
const TEXT_PART_ID = 'fake-text-1';

/**
 * The concrete language model shape (`LanguageModelV2`), extracted from the
 * `ai` package's `LanguageModel` union (which also allows gateway model-id
 * strings). Implemented by hand here because the `ai/test` mock helpers pull
 * in test-only transitive dependencies that are unavailable at runtime.
 */
type FakeLanguageModel = Exclude<LanguageModel, string>;
type ChatCallOptions = Parameters<FakeLanguageModel['doStream']>[0];
type ChatPrompt = ChatCallOptions['prompt'];
type DoStreamResult = Awaited<ReturnType<FakeLanguageModel['doStream']>>;
type StreamPart =
  DoStreamResult['stream'] extends ReadableStream<infer T> ? T : never;
type DoGenerateResult = Awaited<ReturnType<FakeLanguageModel['doGenerate']>>;

function lastUserMessageText(prompt: ChatPrompt): string {
  for (let i = prompt.length - 1; i >= 0; i -= 1) {
    const message = prompt[i];
    if (message.role !== 'user') {
      continue;
    }
    return message.content
      .map((part) => (part.type === 'text' ? part.text : ''))
      .filter((text) => text.length > 0)
      .join(' ');
  }
  return '';
}

function promptCharCount(prompt: ChatPrompt): number {
  let total = 0;
  for (const message of prompt) {
    if (typeof message.content === 'string') {
      total += message.content.length;
      continue;
    }
    for (const part of message.content) {
      if ('text' in part && typeof part.text === 'string') {
        total += part.text.length;
      }
    }
  }
  return total;
}

function buildResponseText(prompt: ChatPrompt): string {
  return (
    FAKE_RESPONSE_PREFIX +
    lastUserMessageText(prompt).slice(0, FAKE_ECHO_MAX_CHARS)
  );
}

function buildUsage(prompt: ChatPrompt, responseText: string) {
  const inputTokens = Math.ceil(promptCharCount(prompt) / 4);
  const outputTokens = Math.ceil(responseText.length / 4);
  return { inputTokens, outputTokens, totalTokens: inputTokens + outputTokens };
}

function buildStreamChunks(options: ChatCallOptions): StreamPart[] {
  const responseText = buildResponseText(options.prompt);
  const deltas: StreamPart[] = [];
  for (let i = 0; i < responseText.length; i += STREAM_TEXT_CHUNK_SIZE) {
    deltas.push({
      type: 'text-delta',
      id: TEXT_PART_ID,
      delta: responseText.slice(i, i + STREAM_TEXT_CHUNK_SIZE),
    });
  }
  return [
    { type: 'stream-start', warnings: [] },
    { type: 'text-start', id: TEXT_PART_ID },
    ...deltas,
    { type: 'text-end', id: TEXT_PART_ID },
    {
      type: 'finish',
      finishReason: 'stop',
      usage: buildUsage(options.prompt, responseText),
    },
  ];
}

/**
 * Deterministic, network-free chat model for CI/e2e runs. Streams the fixed
 * prefix followed by the last user message (truncated), then finishes with
 * length-derived usage numbers.
 */
export function createFakeChatModel(
  modelId: string = FAKE_DEFAULT_CHAT_MODEL,
): LanguageModel {
  const doGenerate: FakeLanguageModel['doGenerate'] = async (
    options,
  ): Promise<DoGenerateResult> => {
    const responseText = buildResponseText(options.prompt);
    return {
      content: [{ type: 'text', text: responseText }],
      finishReason: 'stop',
      usage: buildUsage(options.prompt, responseText),
      warnings: [],
    };
  };
  const doStream: FakeLanguageModel['doStream'] = async (
    options,
  ): Promise<DoStreamResult> => ({
    stream: simulateReadableStream<StreamPart>({
      chunks: buildStreamChunks(options),
      initialDelayInMs: null,
      chunkDelayInMs: null,
    }),
  });
  const model: FakeLanguageModel = {
    specificationVersion: 'v2',
    provider: 'fake',
    modelId,
    supportedUrls: {},
    doGenerate,
    doStream,
  };
  return model;
}

function mulberry32(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Deterministic embedding for a single text: a PRNG seeded from the text's
 * sha256 digest fills the vector, which is then L2-normalized.
 */
export function fakeEmbedding(text: string, dim: number): number[] {
  const digest = createHash('sha256').update(text, 'utf8').digest();
  let seed = 0;
  for (let offset = 0; offset < digest.length; offset += 4) {
    seed ^= digest.readUInt32BE(offset);
  }
  const next = mulberry32(seed);
  const vector = new Array<number>(dim);
  let sumOfSquares = 0;
  for (let i = 0; i < dim; i += 1) {
    const value = next() * 2 - 1;
    vector[i] = value;
    sumOfSquares += value * value;
  }
  const norm = Math.sqrt(sumOfSquares);
  if (norm === 0) {
    vector[0] = 1;
    return vector;
  }
  for (let i = 0; i < dim; i += 1) {
    vector[i] /= norm;
  }
  return vector;
}

export interface FakeEmbeddingOptions {
  modelId?: string;
  dim: number;
}

/** Deterministic, network-free embedding client for CI/e2e runs. */
export function createFakeEmbeddingClient(
  options: FakeEmbeddingOptions,
): EmbeddingClient {
  const modelId = options.modelId ?? FAKE_DEFAULT_EMBEDDING_MODEL;
  return {
    provider: 'fake',
    modelId,
    dim: options.dim,
    embed: (texts) =>
      Promise.resolve(texts.map((text) => fakeEmbedding(text, options.dim))),
  };
}

export interface FakeAdapter {
  languageModel(modelId: string): LanguageModel;
  embeddingClient(modelId: string, dim: number): EmbeddingClient;
}

/** Fake provider behind the shared adapter shape. */
export function createFakeAdapter(): FakeAdapter {
  return {
    languageModel: (modelId) => createFakeChatModel(modelId),
    embeddingClient: (modelId, dim) =>
      createFakeEmbeddingClient({ modelId, dim }),
  };
}
