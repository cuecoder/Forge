import { useCallback, useEffect, useReducer, useRef } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import type { Citation, Message, ToolCallRecord } from '@forge/contracts'
import { normalizeError } from '@/api/errors'
import { qk } from '@/api/queryKeys'
import { streamChat } from '@/api/sse'
import { toastBus } from '@/ui/components/Toast'

export type ChatStreamStatus = 'idle' | 'streaming' | 'error'

/** A tool invocation observed on the live stream; `done` flips when its result arrives. */
export interface ActiveToolCall {
  id: string
  name: string
  args: Record<string, unknown>
  result?: unknown
  isError?: boolean
  done: boolean
}

export interface ChatStreamState {
  status: ChatStreamStatus
  streamText: string
  activeToolCalls: ActiveToolCall[]
  citations: Citation[]
  error: string | null
}

type ChatStreamAction =
  | { type: 'start' }
  | { type: 'token'; delta: string }
  | { type: 'tool_start'; id: string; name: string; args: Record<string, unknown> }
  | { type: 'tool_result'; id: string; name: string; result: unknown; isError: boolean }
  | { type: 'citations'; citations: Citation[] }
  | { type: 'complete' }
  | { type: 'reset' }
  | { type: 'error'; message: string }

const initialState: ChatStreamState = {
  status: 'idle',
  streamText: '',
  activeToolCalls: [],
  citations: [],
  error: null,
}

function reducer(state: ChatStreamState, action: ChatStreamAction): ChatStreamState {
  switch (action.type) {
    case 'start':
      return { ...initialState, status: 'streaming' }
    case 'token':
      return { ...state, streamText: state.streamText + action.delta }
    case 'tool_start': {
      const call: ActiveToolCall = {
        id: action.id,
        name: action.name,
        args: action.args,
        done: false,
      }
      return { ...state, activeToolCalls: [...state.activeToolCalls, call] }
    }
    case 'tool_result': {
      const exists = state.activeToolCalls.some((c) => c.id === action.id)
      const next: ActiveToolCall[] = exists
        ? state.activeToolCalls.map((c) =>
            c.id === action.id
              ? { ...c, result: action.result, isError: action.isError, done: true }
              : c,
          )
        : [
            ...state.activeToolCalls,
            {
              id: action.id,
              name: action.name,
              args: {},
              result: action.result,
              isError: action.isError,
              done: true,
            },
          ]
      return { ...state, activeToolCalls: next }
    }
    case 'citations':
      return { ...state, citations: [...state.citations, ...action.citations] }
    case 'complete':
    case 'reset':
      return initialState
    case 'error':
      return { ...state, status: 'error', error: action.message }
    default:
      return state
  }
}

export interface UseChatStreamOptions {
  agentId: string
  /** Current route conversation id; omitted until the first turn creates one. */
  conversationId?: string
  /** Fired when the stream reports a conversation id other than the current one. */
  onConversation?: (conversationId: string) => void
  /** Fired with the final assistant message once the turn resolves. */
  onComplete?: (message: Message) => void
  /**
   * Fired when the stream reports an error event, after the conversation's
   * message history has been re-fetched (the server persists the turn, so the
   * refetched history owns the user message and any partial reply).
   */
  onError?: (message: string) => void
}

export interface UseChatStreamResult extends ChatStreamState {
  isStreaming: boolean
  send: (message: string) => void
  abort: () => void
}

function isAbortError(error: unknown): boolean {
  return error instanceof DOMException && error.name === 'AbortError'
}

/**
 * Drives one chat turn at a time over the `/chat` SSE endpoint and reduces the
 * event stream into renderable state (token buffer, live tool calls, citations).
 * The caller owns the message list; resolved turns are handed back via
 * `onComplete` and the relevant query caches are invalidated here.
 */
export function useChatStream(options: UseChatStreamOptions): UseChatStreamResult {
  const [state, dispatchBase] = useReducer(reducer, initialState)
  const queryClient = useQueryClient()

  // Refs mirror the latest state/options so the long-lived stream loop never
  // reads stale closures.
  const stateRef = useRef(state)
  const optionsRef = useRef(options)
  optionsRef.current = options
  const controllerRef = useRef<AbortController | null>(null)
  const streamCidRef = useRef<string | undefined>(undefined)
  const mountedRef = useRef(true)

  const dispatch = useCallback((action: ChatStreamAction) => {
    stateRef.current = reducer(stateRef.current, action)
    if (mountedRef.current) dispatchBase(action)
  }, [])

  const abort = useCallback(() => {
    controllerRef.current?.abort()
  }, [])

  /**
   * Salvage whatever streamed before the turn was cut short (stop button,
   * conversation switch, dropped connection) as a resolved assistant message.
   */
  const finalizePartial = useCallback(() => {
    const { streamText, activeToolCalls } = stateRef.current
    const cid = streamCidRef.current
    if (mountedRef.current && cid && (streamText || activeToolCalls.length > 0)) {
      const toolCalls: ToolCallRecord[] = activeToolCalls.map((c) => ({
        id: c.id,
        toolName: c.name,
        args: c.args,
        result: c.result,
        isError: c.isError,
      }))
      optionsRef.current.onComplete?.({
        id: crypto.randomUUID(),
        conversationId: cid,
        role: 'assistant',
        content: streamText || null,
        toolCalls: toolCalls.length > 0 ? toolCalls : undefined,
        citations:
          stateRef.current.citations.length > 0 ? stateRef.current.citations : undefined,
        createdAt: new Date().toISOString(),
      })
    }
    dispatch({ type: 'reset' })
  }, [dispatch])

  const send = useCallback(
    (message: string) => {
      if (stateRef.current.status === 'streaming') return
      const { agentId } = optionsRef.current
      const controller = new AbortController()
      controllerRef.current = controller
      let cid = optionsRef.current.conversationId
      streamCidRef.current = cid
      dispatch({ type: 'start' })

      const run = async () => {
        try {
          const events = streamChat(
            '/chat',
            { agentId, conversationId: cid, message },
            { signal: controller.signal },
          )
          for await (const event of events) {
            switch (event.type) {
              case 'message_start':
                if (event.conversationId !== cid) {
                  cid = event.conversationId
                  streamCidRef.current = cid
                  if (mountedRef.current) optionsRef.current.onConversation?.(cid)
                }
                break
              case 'token':
                dispatch({ type: 'token', delta: event.delta })
                break
              case 'tool_call_start':
                dispatch({
                  type: 'tool_start',
                  id: event.toolCallId,
                  name: event.toolName,
                  args: event.args,
                })
                break
              case 'tool_call_result':
                dispatch({
                  type: 'tool_result',
                  id: event.toolCallId,
                  name: event.toolName,
                  result: event.result,
                  isError: event.isError,
                })
                break
              case 'rag_sources':
                dispatch({ type: 'citations', citations: event.citations })
                break
              case 'message_complete': {
                const resolved: Message = {
                  id: event.messageId,
                  conversationId: cid ?? '',
                  role: 'assistant',
                  content: event.content,
                  toolCalls: event.toolCalls,
                  citations: event.citations,
                  usage: event.usage,
                  createdAt: new Date().toISOString(),
                }
                if (mountedRef.current) optionsRef.current.onComplete?.(resolved)
                dispatch({ type: 'complete' })
                if (cid) {
                  void queryClient.invalidateQueries({
                    queryKey: qk.conversations.messages(cid),
                  })
                }
                break
              }
              case 'error': {
                dispatch({ type: 'error', message: event.message })
                toastBus.emit(event.message, 'error')
                // The server persisted the turn before erroring; refetch the
                // history so it owns the user message and partial reply, then
                // hand off (clear optimistic/stream copies) to avoid doubles.
                if (cid) {
                  await queryClient.invalidateQueries({
                    queryKey: qk.conversations.messages(cid),
                  })
                }
                if (controllerRef.current !== controller) break
                if (mountedRef.current) optionsRef.current.onError?.(event.message)
                dispatch({ type: 'reset' })
                break
              }
            }
          }
          // A newer send owns the state now; leave its turn untouched.
          if (controllerRef.current !== controller) return
          // Stream closed without message_complete or an error event.
          if (stateRef.current.status === 'streaming') finalizePartial()
        } catch (error) {
          // A newer send owns the state now; leave its turn untouched.
          if (controllerRef.current !== controller) return
          if (isAbortError(error)) {
            finalizePartial()
          } else {
            const apiError = normalizeError(error)
            dispatch({ type: 'error', message: apiError.message })
            toastBus.emit(apiError.message, 'error')
          }
        } finally {
          if (controllerRef.current === controller) controllerRef.current = null
          // Conversation ordering/titles change after every turn.
          void queryClient.invalidateQueries({ queryKey: qk.conversations.root })
        }
      }

      void run()
    },
    [dispatch, finalizePartial, queryClient],
  )

  // Switching to a different conversation cancels any in-flight turn and
  // clears leftover stream state. The replace-navigation after message_start
  // lands on the stream's own conversation id, so it never trips this.
  const { conversationId } = options
  useEffect(() => {
    if (streamCidRef.current === conversationId) return
    if (stateRef.current.status === 'streaming') {
      controllerRef.current?.abort()
    } else if (stateRef.current.status !== 'idle' || stateRef.current.streamText) {
      dispatch({ type: 'reset' })
    }
  }, [conversationId, dispatch])

  useEffect(() => {
    mountedRef.current = true
    return () => {
      mountedRef.current = false
      controllerRef.current?.abort()
    }
  }, [])

  return {
    ...state,
    isStreaming: state.status === 'streaming',
    send,
    abort,
  }
}
