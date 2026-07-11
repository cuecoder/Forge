import type { ChatEvent, ChatRequest } from '@forge/contracts'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { ids } from '@/test/fixtures'
import { streamChat } from './sse'
import { tokenStore } from './tokenStore'

const chatBody: ChatRequest = { agentId: ids.agentSupport, message: 'hi' }

const sseBlock = (event: unknown) => `data: ${JSON.stringify(event)}\n\n`

function streamResponse(chunks: string[]): Response {
  const encoder = new TextEncoder()
  const body = new ReadableStream<Uint8Array>({
    start(controller) {
      for (const chunk of chunks) controller.enqueue(encoder.encode(chunk))
      controller.close()
    },
  })
  return new Response(body, {
    status: 200,
    headers: { 'Content-Type': 'text/event-stream' },
  })
}

async function collect(gen: AsyncGenerator<ChatEvent>): Promise<ChatEvent[]> {
  const events: ChatEvent[] = []
  for await (const event of gen) events.push(event)
  return events
}

describe('streamChat()', () => {
  beforeEach(() => {
    tokenStore.set('test-access-token')
    // parseBlock warns about the deliberately malformed payloads below.
    vi.spyOn(console, 'warn').mockImplementation(() => {})
  })

  it('reassembles events across chunk boundaries, skips invalid lines, and stops at [DONE]', async () => {
    const messageStart = sseBlock({
      type: 'message_start',
      conversationId: ids.conversation,
      messageId: ids.message,
    })
    const tokenA = sseBlock({ type: 'token', delta: 'Hel' })
    const tokenB = sseBlock({ type: 'token', delta: 'lo!' })
    const toolStart = sseBlock({
      type: 'tool_call_start',
      toolCallId: 'call_1',
      toolName: 'kb_search',
      args: { query: 'refunds' },
    })
    const toolResult = sseBlock({
      type: 'tool_call_result',
      toolCallId: 'call_1',
      toolName: 'kb_search',
      result: { hits: 2 },
      isError: false,
    })
    const malformedJson = 'data: {"type": "token", "delta": \n\n'
    const invalidSchema = sseBlock({ type: 'mystery_event', payload: 1 })
    const complete = sseBlock({
      type: 'message_complete',
      messageId: ids.message,
      content: 'Hello!',
    })
    const done = 'data: [DONE]\n\n'
    const afterDone = sseBlock({ type: 'token', delta: 'MUST NOT APPEAR' })

    const chunks = [
      // Boundary cuts tokenA's JSON mid-payload.
      messageStart + tokenA.slice(0, 18),
      // Rest of tokenA, a full event, and the start of another JSON object.
      tokenA.slice(18) + tokenB + toolStart.slice(0, 11),
      toolStart.slice(11) + toolResult + malformedJson,
      invalidSchema + complete + done + afterDone,
    ]

    const fetchSpy = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValue(streamResponse(chunks))

    const events = await collect(streamChat('/chat', chatBody))

    expect(events.map((event) => event.type)).toEqual([
      'message_start',
      'token',
      'token',
      'tool_call_start',
      'tool_call_result',
      'message_complete',
    ])
    expect(events[0]).toEqual({
      type: 'message_start',
      conversationId: ids.conversation,
      messageId: ids.message,
    })
    expect(events[1]).toEqual({ type: 'token', delta: 'Hel' })
    expect(events[2]).toEqual({ type: 'token', delta: 'lo!' })
    expect(events[3]).toMatchObject({
      type: 'tool_call_start',
      toolCallId: 'call_1',
      args: { query: 'refunds' },
    })
    expect(events[4]).toMatchObject({
      type: 'tool_call_result',
      toolCallId: 'call_1',
      result: { hits: 2 },
      isError: false,
    })
    expect(events[5]).toMatchObject({
      type: 'message_complete',
      content: 'Hello!',
    })

    // Single POST with auth + SSE accept headers.
    expect(fetchSpy).toHaveBeenCalledTimes(1)
    const [url, init] = fetchSpy.mock.calls[0]
    expect(String(url)).toBe('/api/v1/chat')
    expect(init?.method).toBe('POST')
    expect((init?.headers as Record<string, string>)['Authorization']).toBe(
      'Bearer test-access-token',
    )
    expect((init?.headers as Record<string, string>)['Accept']).toBe(
      'text/event-stream',
    )
  })

  it('flushes a trailing event that arrives without a closing blank line', async () => {
    const chunks = [
      sseBlock({
        type: 'message_start',
        conversationId: ids.conversation,
        messageId: ids.message,
      }),
      // Stream closes right after this line — no trailing '\n\n'.
      'data: {"type":"token","delta":"tail"}',
    ]
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(streamResponse(chunks))

    const events = await collect(streamChat('/chat', chatBody))

    expect(events).toHaveLength(2)
    expect(events[1]).toEqual({ type: 'token', delta: 'tail' })
  })

  it('parses CRLF-framed streams ("\\r\\n\\r\\n" block separators)', async () => {
    const chunks = [
      'data: {"type":"token","delta":"Hel"}\r\n\r\ndata: {"type":"token","delta":"lo!"}\r',
      '\n\r\ndata: [DONE]\r\n\r\n',
      'data: {"type":"token","delta":"MUST NOT APPEAR"}\r\n\r\n',
    ]
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(streamResponse(chunks))

    const events = await collect(streamChat('/chat', chatBody))

    expect(events).toEqual([
      { type: 'token', delta: 'Hel' },
      { type: 'token', delta: 'lo!' },
    ])
  })

  it('refreshes once on 401 and retries the stream with the new token', async () => {
    let chatCalls = 0
    const authHeaders: (string | undefined)[] = []

    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
      const url = String(input)
      if (url.endsWith('/auth/refresh')) {
        return new Response(JSON.stringify({ accessToken: 'fresh-token' }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        })
      }
      chatCalls += 1
      authHeaders.push((init?.headers as Record<string, string>)?.['Authorization'])
      if (chatCalls === 1) {
        return new Response(
          JSON.stringify({
            statusCode: 401,
            code: 'UNAUTHORIZED',
            message: 'Token expired',
          }),
          { status: 401, headers: { 'Content-Type': 'application/json' } },
        )
      }
      return streamResponse([
        sseBlock({ type: 'token', delta: 'ok' }),
        'data: [DONE]\n\n',
      ])
    })

    const events = await collect(streamChat('/chat', chatBody))

    expect(events).toEqual([{ type: 'token', delta: 'ok' }])
    expect(chatCalls).toBe(2)
    expect(authHeaders).toEqual(['Bearer test-access-token', 'Bearer fresh-token'])
  })
})
