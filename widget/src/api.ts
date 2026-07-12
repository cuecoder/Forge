import type { ChatEvent, PublicWidgetConfigResponse } from '@forge/contracts';
import type { WidgetEnv } from './env';

export class ApiError extends Error {
  readonly status: number;

  constructor(status: number) {
    super('Request failed with status ' + status);
    this.name = 'ApiError';
    this.status = status;
  }
}

export interface ChatRequestBody {
  conversationId?: string;
  message: string;
}

function authHeaders(env: WidgetEnv): Record<string, string> {
  return { Authorization: 'Bearer ' + env.token };
}

export async function fetchConfig(
  env: WidgetEnv,
): Promise<PublicWidgetConfigResponse> {
  const res = await fetch(env.apiBase + '/api/v1/public/widget/config', {
    headers: authHeaders(env),
  });
  if (!res.ok) throw new ApiError(res.status);
  return (await res.json()) as PublicWidgetConfigResponse;
}

/**
 * Streams a chat turn over SSE. Each `data:` line carries one JSON-encoded
 * ChatEvent; the stream ends with a literal `data: [DONE]` sentinel.
 *
 * Events are trusted (no runtime schema validation — zod must never enter
 * the bundle); malformed lines are skipped.
 */
export async function streamChat(
  env: WidgetEnv,
  body: ChatRequestBody,
  onEvent: (event: ChatEvent) => void,
  signal: AbortSignal,
): Promise<void> {
  const res = await fetch(env.apiBase + '/api/v1/public/chat', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...authHeaders(env) },
    body: JSON.stringify(body),
    signal,
  });
  if (!res.ok) throw new ApiError(res.status);
  if (!res.body) throw new ApiError(0);

  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';

  const handleLine = (line: string): boolean => {
    if (!line.startsWith('data:')) return false;
    const payload = line.slice(5).trim();
    if (payload === '[DONE]') return true;
    try {
      onEvent(JSON.parse(payload) as ChatEvent);
    } catch {
      // Malformed frame — skip it and keep reading.
    }
    return false;
  };

  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    // Normalize CRLF framing so '\r\n\r\n' block separators split too.
    buffer += decoder.decode(value, { stream: true }).replace(/\r/g, '');
    const frames = buffer.split('\n\n');
    buffer = frames.pop() ?? '';
    for (const frame of frames) {
      for (const line of frame.split('\n')) {
        if (handleLine(line)) return;
      }
    }
  }

  // Flush anything left in the buffer (stream closed without a blank line).
  for (const line of buffer.split('\n')) {
    if (handleLine(line)) return;
  }
}
