import type { StreamingState } from './App';
import { MiniMarkdown } from './MiniMarkdown';

export function Streaming({ state }: { state: StreamingState }) {
  return (
    <div class="fw-msg fw-msg-assistant">
      <div class="fw-bubble">
        {state.text ? (
          <>
            <MiniMarkdown text={state.text} />
            <span class="fw-caret" aria-hidden="true" />
          </>
        ) : (
          <span class="fw-typing" aria-label="Typing">
            <i />
            <i />
            <i />
          </span>
        )}
      </div>
      {state.toolActive && (
        <div class="fw-tool">{'Using ' + state.toolActive + '…'}</div>
      )}
    </div>
  );
}
