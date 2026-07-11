import type { StoredMessage } from '../session';
import type { ResolvedTheme } from '../theme';
import type { StreamingState } from './App';
import { Composer } from './Composer';
import { MessageList } from './MessageList';
import { PanelHeader } from './PanelHeader';
import { PoweredBy } from './PoweredBy';

interface PanelProps {
  theme: ResolvedTheme;
  messages: StoredMessage[];
  streaming: StreamingState | null;
  errorText: string | null;
  onRetry: (() => void) | null;
  onSend: (text: string) => void;
  onReset: () => void;
  onMinimize: () => void;
}

export function Panel({
  theme,
  messages,
  streaming,
  errorText,
  onRetry,
  onSend,
  onReset,
  onMinimize,
}: PanelProps) {
  return (
    <div class="fw-panel" role="dialog" aria-label={theme.title}>
      <PanelHeader
        title={theme.title}
        onReset={onReset}
        onMinimize={onMinimize}
      />
      <MessageList
        messages={messages}
        streaming={streaming}
        welcomeMessage={theme.welcomeMessage}
        errorText={errorText}
        onRetry={onRetry}
      />
      <Composer
        placeholder={theme.inputPlaceholder}
        disabled={streaming !== null}
        onSend={onSend}
      />
      <PoweredBy />
    </div>
  );
}
