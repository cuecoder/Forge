import { act, renderHook, waitFor } from '@testing-library/react'
import { QueryClientProvider } from '@tanstack/react-query'
import type { ReactNode } from 'react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { ChatEvent } from '@forge/contracts'
import { streamChat } from '@/api/sse'
import { ids } from '@/test/fixtures'
import { createTestQueryClient } from '@/test/renderWithProviders'
import { useChatStream } from './useChatStream'

vi.mock('@/api/sse', () => ({
  streamChat: vi.fn(),
}))

const mockStreamChat = vi.mocked(streamChat)

/** Async generator whose events are pushed in from the test body. */
function pushableStream() {
  const queue: ChatEvent[] = []
  let notify: (() => void) | null = null
  let ended = false

  async function* stream(): AsyncGenerator<ChatEvent, void, undefined> {
    for (;;) {
      while (queue.length > 0) yield queue.shift() as ChatEvent
      if (ended) return
      await new Promise<void>((resolve) => {
        notify = resolve
      })
    }
  }

  const wake = () => {
    notify?.()
    notify = null
  }

  return {
    stream: stream(),
    push(event: ChatEvent) {
      queue.push(event)
      wake()
    },
    end() {
      ended = true
      wake()
    },
  }
}

function createWrapper() {
  const queryClient = createTestQueryClient()
  return function Wrapper({ children }: { children: ReactNode }) {
    return <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
  }
}

const messageStart: ChatEvent = {
  type: 'message_start',
  conversationId: ids.conversation,
  messageId: ids.message,
}

describe('useChatStream', () => {
  beforeEach(() => {
    mockStreamChat.mockReset()
  })

  it('reduces a full turn: tokens, tool call upsert, citations, completion', async () => {
    const source = pushableStream()
    mockStreamChat.mockReturnValue(source.stream)
    const onConversation = vi.fn()
    const onComplete = vi.fn()

    const { result } = renderHook(
      () => useChatStream({ agentId: ids.agentSupport, onConversation, onComplete }),
      { wrapper: createWrapper() },
    )

    expect(result.current.status).toBe('idle')

    act(() => {
      result.current.send('hello')
    })
    expect(result.current.isStreaming).toBe(true)
    expect(mockStreamChat).toHaveBeenCalledWith(
      '/chat',
      { agentId: ids.agentSupport, conversationId: undefined, message: 'hello' },
      { signal: expect.any(AbortSignal) },
    )

    // A second send while streaming is ignored.
    act(() => {
      result.current.send('should be dropped')
    })
    expect(mockStreamChat).toHaveBeenCalledTimes(1)

    await act(async () => {
      source.push(messageStart)
    })
    await waitFor(() => expect(onConversation).toHaveBeenCalledWith(ids.conversation))

    await act(async () => {
      source.push({ type: 'token', delta: 'Hel' })
      source.push({ type: 'token', delta: 'lo!' })
    })
    await waitFor(() => expect(result.current.streamText).toBe('Hello!'))

    await act(async () => {
      source.push({
        type: 'tool_call_start',
        toolCallId: 'call_1',
        toolName: 'kb_search',
        args: { query: 'refunds' },
      })
    })
    await waitFor(() => expect(result.current.activeToolCalls).toHaveLength(1))
    expect(result.current.activeToolCalls[0]).toMatchObject({
      id: 'call_1',
      name: 'kb_search',
      args: { query: 'refunds' },
      done: false,
    })

    await act(async () => {
      source.push({
        type: 'tool_call_result',
        toolCallId: 'call_1',
        toolName: 'kb_search',
        result: { hits: 2 },
        isError: false,
      })
    })
    await waitFor(() =>
      expect(result.current.activeToolCalls[0]).toMatchObject({
        id: 'call_1',
        result: { hits: 2 },
        isError: false,
        done: true,
      }),
    )

    // A result with no matching start is upserted as an already-done call.
    await act(async () => {
      source.push({
        type: 'tool_call_result',
        toolCallId: 'call_orphan',
        toolName: 'http_get',
        result: 'ok',
        isError: false,
      })
    })
    await waitFor(() => expect(result.current.activeToolCalls).toHaveLength(2))
    expect(result.current.activeToolCalls[1]).toMatchObject({
      id: 'call_orphan',
      name: 'http_get',
      args: {},
      done: true,
    })

    await act(async () => {
      source.push({
        type: 'rag_sources',
        citations: [
          {
            documentId: ids.document,
            documentTitle: 'getting-started.pdf',
            chunkId: ids.kb,
            snippet: 'Refunds are processed within 5 days.',
            score: 0.92,
          },
        ],
      })
    })
    await waitFor(() => expect(result.current.citations).toHaveLength(1))

    await act(async () => {
      source.push({
        type: 'message_complete',
        messageId: ids.message,
        content: 'Hello!',
        usage: { inputTokens: 10, outputTokens: 5 },
      })
      source.end()
    })

    await waitFor(() => expect(onComplete).toHaveBeenCalledTimes(1))
    expect(onComplete).toHaveBeenCalledWith(
      expect.objectContaining({
        id: ids.message,
        conversationId: ids.conversation,
        role: 'assistant',
        content: 'Hello!',
        usage: { inputTokens: 10, outputTokens: 5 },
      }),
    )
    // Completion resets the live-stream state.
    await waitFor(() => expect(result.current.status).toBe('idle'))
    expect(result.current.streamText).toBe('')
    expect(result.current.activeToolCalls).toEqual([])
    expect(result.current.citations).toEqual([])
  })

  it('abort() salvages the partial turn through onComplete and resets to idle', async () => {
    mockStreamChat.mockImplementation((_path, _body, options) => {
      async function* gen(): AsyncGenerator<ChatEvent, void, undefined> {
        yield messageStart
        yield { type: 'token', delta: 'partial answer' }
        await new Promise<never>((_, reject) => {
          options?.signal?.addEventListener('abort', () =>
            reject(new DOMException('Aborted', 'AbortError')),
          )
        })
      }
      return gen()
    })
    const onComplete = vi.fn()

    const { result } = renderHook(
      () => useChatStream({ agentId: ids.agentSupport, onComplete }),
      { wrapper: createWrapper() },
    )

    act(() => {
      result.current.send('hello')
    })
    await waitFor(() => expect(result.current.streamText).toBe('partial answer'))

    act(() => {
      result.current.abort()
    })

    await waitFor(() => expect(onComplete).toHaveBeenCalledTimes(1))
    expect(onComplete).toHaveBeenCalledWith(
      expect.objectContaining({
        conversationId: ids.conversation,
        role: 'assistant',
        content: 'partial answer',
      }),
    )
    expect(result.current.status).toBe('idle')
    expect(result.current.streamText).toBe('')
  })

  it('surfaces stream error events without salvaging a message', async () => {
    const source = pushableStream()
    mockStreamChat.mockReturnValue(source.stream)
    const onComplete = vi.fn()
    const onError = vi.fn()

    const { result } = renderHook(
      () => useChatStream({ agentId: ids.agentSupport, onComplete, onError }),
      { wrapper: createWrapper() },
    )

    act(() => {
      result.current.send('hello')
    })
    await act(async () => {
      source.push(messageStart)
      source.push({ type: 'token', delta: 'Hel' })
      source.push({ type: 'error', code: 'PROVIDER_ERROR', message: 'Provider exploded' })
      source.end()
    })

    await waitFor(() => expect(onError).toHaveBeenCalledWith('Provider exploded'))
    // Once the history refetch owns the persisted turn, live state resets so
    // the partial is not rendered twice.
    await waitFor(() => expect(result.current.status).toBe('idle'))
    expect(result.current.error).toBeNull()
    expect(result.current.streamText).toBe('')
    expect(onComplete).not.toHaveBeenCalled()
  })
})
