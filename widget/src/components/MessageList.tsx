import { useEffect, useRef } from 'preact/hooks';
import type { StoredMessage } from '../session';
import type { StreamingState } from './App';
import { Message } from './Message';
import { Streaming } from './Streaming';

interface MessageListProps {
  messages: StoredMessage[];
  streaming: StreamingState | null;
  welcomeMessage: string | null;
  errorText: string | null;
  onRetry: (() => void) | null;
}

export function MessageList({
  messages,
  streaming,
  welcomeMessage,
  errorText,
  onRetry,
}: MessageListProps) {
  const scrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = scrollRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [messages.length, streaming?.text, streaming?.toolActive, errorText]);

  return (
    <div class="fw-messages" ref={scrollRef}>
      {messages.length === 0 && welcomeMessage && (
        <Message role="assistant" content={welcomeMessage} />
      )}
      {messages.map((message, index) => (
        <Message key={index} role={message.role} content={message.content} />
      ))}
      {streaming && <Streaming state={streaming} />}
      {errorText && (
        <div class="fw-error" role="alert">
          <span>{errorText}</span>
          {onRetry && (
            <button type="button" class="fw-error-retry" onClick={onRetry}>
              Retry
            </button>
          )}
        </div>
      )}
    </div>
  );
}
