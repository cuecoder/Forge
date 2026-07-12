import { ChatEventSchema, type ChatEvent, type ChatRequest } from '@forge/contracts'
import { API_BASE } from './config'
import { ApiError, errorFromResponse, normalizeError } from './errors'
import { refreshAccessToken } from './refresh'
import { tokenStore } from './tokenStore'

export interface StreamChatOptions {
  signal?: AbortSignal
}

const DONE = Symbol('sse-done')

function isAbortError(error: unknown): boolean {
  return error instanceof DOMException && error.name === 'AbortError'
}

async function openStream(
  path: string,
  body: ChatRequest,
  signal: AbortSignal | undefined,
  isRetry: boolean,
): Promise<Response> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    Accept: 'text/event-stream',
  }
  const token = tokenStore.get()
  if (token) headers['Authorization'] = `Bearer ${token}`

  let res: Response
  try {
    res = await fetch(`${API_BASE}${path}`, {
      method: 'POST',
      headers,
      body: JSON.stringify(body),
      credentials: 'include',
      signal,
    })
  } catch (error) {
    // Preserve aborts so callers can distinguish user cancellation.
    if (isAbortError(error)) throw error
    throw normalizeError(error)
  }

  // Refresh-and-retry only makes sense when the request carried a bearer
  // token; an anonymous 401 must surface directly.
  if (res.status === 401 && !isRetry && token && !path.startsWith('/auth/')) {
    await refreshAccessToken()
    return openStream(path, body, signal, true)
  }
  if (!res.ok) throw await errorFromResponse(res)
  return res
}

/** Parse one SSE block ('\n\n'-delimited) into chat events or the DONE mark. */
function* parseBlock(block: string): Generator<ChatEvent | typeof DONE> {
  for (const rawLine of block.split('\n')) {
    const line = rawLine.trimEnd()
    if (!line.startsWith('data:')) continue
    const payload = line.slice('data:'.length).trim()
    if (payload === '[DONE]') {
      yield DONE
      return
    }
    if (!payload) continue
    let parsed: unknown
    try {
      parsed = JSON.parse(payload)
    } catch {
      if (import.meta.env.DEV) console.warn('Skipping malformed SSE payload', payload)
      continue
    }
    const result = ChatEventSchema.safeParse(parsed)
    if (result.success) {
      yield result.data
    } else if (import.meta.env.DEV) {
      console.warn('Skipping invalid chat event', result.error, parsed)
    }
  }
}

/**
 * Stream a chat turn over SSE. Yields validated ChatEvents and returns when
 * the `data: [DONE]` sentinel arrives or the stream closes.
 */
export async function* streamChat(
  path: string,
  body: ChatRequest,
  options: StreamChatOptions = {},
): AsyncGenerator<ChatEvent, void, undefined> {
  if (!tokenStore.get()) await refreshAccessToken()

  const res = await openStream(path, body, options.signal, false)
  if (!res.body) {
    throw new ApiError({
      statusCode: res.status,
      code: 'STREAM_ERROR',
      message: 'Response has no readable body',
    })
  }

  const reader = res.body.getReader()
  const decoder = new TextDecoder()
  let buffer = ''

  try {
    for (;;) {
      const { done, value } = await reader.read()
      if (done) break
      // Normalize CRLF framing so '\r\n\r\n' block separators split too.
      buffer += decoder.decode(value, { stream: true }).replace(/\r/g, '')
      let sepIndex = buffer.indexOf('\n\n')
      while (sepIndex !== -1) {
        const block = buffer.slice(0, sepIndex)
        buffer = buffer.slice(sepIndex + 2)
        for (const event of parseBlock(block)) {
          if (event === DONE) return
          yield event
        }
        sepIndex = buffer.indexOf('\n\n')
      }
    }
    // Flush a final block that arrived without a trailing blank line.
    buffer += decoder.decode().replace(/\r/g, '')
    if (buffer.trim()) {
      for (const event of parseBlock(buffer)) {
        if (event === DONE) return
        yield event
      }
    }
  } finally {
    // Stop the network stream if the consumer exits early.
    reader.cancel().catch(() => {})
  }
}
