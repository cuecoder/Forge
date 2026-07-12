import type { ChatEvent } from '@forge/contracts';
import { useCallback, useEffect, useRef, useState } from 'preact/hooks';
import { ApiError, fetchConfig, streamChat } from '../api';
import type { WidgetEnv } from '../env';
import * as session from '../session';
import type { StoredMessage } from '../session';
import { applyTheme, mergeTheme } from '../theme';
import type { ResolvedTheme } from '../theme';
import { Bubble } from './Bubble';
import { Panel } from './Panel';

export interface StreamingState {
  text: string;
  toolActive: string | null;
}

interface AppProps {
  env: WidgetEnv;
  /** Shadow host element — receives the theme's CSS custom properties. */
  host: HTMLElement;
}

export function App({ env, host }: AppProps) {
  const [theme, setTheme] = useState<ResolvedTheme | null>(null);
  const [dead, setDead] = useState(false);
  const [open, setOpen] = useState(false);
  const [messages, setMessages] = useState<StoredMessage[]>([]);
  const [streaming, setStreaming] = useState<StreamingState | null>(null);
  const [errorText, setErrorText] = useState<string | null>(null);
  const [retryText, setRetryText] = useState<string | null>(null);
  const [unread, setUnread] = useState(false);

  const cidRef = useRef<string | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  /** Assistant text accumulated by the in-flight turn; '' once it settles. */
  const partialRef = useRef('');
  const openRef = useRef(open);
  openRef.current = open;

  useEffect(() => {
    let cancelled = false;
    const stored = session.load(env.token);
    cidRef.current = stored.conversationId;
    setMessages(stored.messages);

    fetchConfig(env).then(
      (config) => {
        if (!cancelled) setTheme(mergeTheme(config, env));
      },
      (err: unknown) => {
        if (cancelled) return;
        if (
          err instanceof ApiError &&
          (err.status === 403 || err.status === 404)
        ) {
          // Token revoked or unknown — render nothing, silently.
          setDead(true);
        } else {
          // Transient failure — fall back to attribute/default theming.
          setTheme(mergeTheme(null, env));
        }
      },
    );

    return () => {
      cancelled = true;
    };
  }, [env]);

  useEffect(() => {
    if (theme) applyTheme(host, theme);
  }, [theme, host]);

  const pushAssistant = useCallback(
    (content: string) => {
      setMessages((prev) => {
        const next: StoredMessage[] = [
          ...prev,
          { role: 'assistant', content },
        ];
        session.saveMessages(env.token, next);
        return next;
      });
      if (!openRef.current) setUnread(true);
    },
    [env],
  );

  const send = useCallback(
    (text: string, isRetry = false) => {
      const trimmed = text.trim();
      if (!trimmed) return;

      // A new send aborts any in-flight stream (closing the panel does not).
      // The backend persists what already streamed, so keep it in the
      // transcript instead of discarding it.
      const salvaged = partialRef.current;
      abortRef.current?.abort();
      partialRef.current = '';
      const controller = new AbortController();
      abortRef.current = controller;

      setErrorText(null);
      setRetryText(null);
      if (salvaged) pushAssistant(salvaged);
      if (!isRetry) {
        setMessages((prev) => {
          const next: StoredMessage[] = [
            ...prev,
            { role: 'user', content: trimmed },
          ];
          session.saveMessages(env.token, next);
          return next;
        });
      }
      setStreaming({ text: '', toolActive: null });

      let accumulated = '';
      let settled = false;

      const onEvent = (event: ChatEvent) => {
        switch (event.type) {
          case 'message_start':
            cidRef.current = event.conversationId;
            session.saveConversation(env.token, event.conversationId);
            break;
          case 'token':
            accumulated += event.delta;
            partialRef.current = accumulated;
            setStreaming((s) => (s ? { ...s, text: s.text + event.delta } : s));
            break;
          case 'tool_call_start':
            setStreaming((s) => (s ? { ...s, toolActive: event.toolName } : s));
            break;
          case 'tool_call_result':
            setStreaming((s) => (s ? { ...s, toolActive: null } : s));
            break;
          case 'rag_sources':
            // Citations are not surfaced in the embedded widget.
            break;
          case 'message_complete':
            settled = true;
            partialRef.current = '';
            setStreaming(null);
            pushAssistant(event.content);
            break;
          case 'error':
            settled = true;
            partialRef.current = '';
            setStreaming(null);
            setErrorText(event.message || 'Something went wrong.');
            setRetryText(trimmed);
            break;
        }
      };

      streamChat(
        env,
        {
          ...(cidRef.current ? { conversationId: cidRef.current } : {}),
          message: trimmed,
        },
        onEvent,
        controller.signal,
      ).then(
        () => {
          if (settled || controller.signal.aborted) return;
          // Stream ended without message_complete — keep whatever arrived.
          partialRef.current = '';
          setStreaming(null);
          if (accumulated) pushAssistant(accumulated);
        },
        (err: unknown) => {
          if (controller.signal.aborted) return;
          partialRef.current = '';
          setStreaming(null);
          setErrorText(
            err instanceof ApiError && err.status > 0
              ? err.status === 429
                ? 'Too many messages. Please wait a moment.'
                : 'Something went wrong. Please try again.'
              : 'Could not reach the server.',
          );
          setRetryText(trimmed);
        },
      );
    },
    [env, pushAssistant],
  );

  const handleRetry = useCallback(() => {
    if (retryText) send(retryText, true);
  }, [retryText, send]);

  const handleReset = useCallback(() => {
    abortRef.current?.abort();
    abortRef.current = null;
    partialRef.current = '';
    cidRef.current = null;
    setStreaming(null);
    setErrorText(null);
    setRetryText(null);
    setMessages([]);
    session.reset(env.token);
  }, [env]);

  const toggleOpen = useCallback(() => {
    setOpen((prev) => {
      if (!prev) setUnread(false);
      return !prev;
    });
  }, []);

  if (dead || !theme) return null;

  return (
    <div
      class={'fw-root ' + (theme.position === 'bottom-left' ? 'fw-left' : 'fw-right')}
    >
      {open && (
        <Panel
          theme={theme}
          messages={messages}
          streaming={streaming}
          errorText={errorText}
          onRetry={retryText ? handleRetry : null}
          onSend={send}
          onReset={handleReset}
          onMinimize={toggleOpen}
        />
      )}
      <Bubble open={open} unread={unread && !open} onClick={toggleOpen} />
    </div>
  );
}
