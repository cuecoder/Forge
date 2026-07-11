import type { StoredMessage } from '../session';
import { MiniMarkdown } from './MiniMarkdown';

export function Message({ role, content }: StoredMessage) {
  return (
    <div class={'fw-msg ' + (role === 'user' ? 'fw-msg-user' : 'fw-msg-assistant')}>
      <div class="fw-bubble">
        {role === 'assistant' ? <MiniMarkdown text={content} /> : content}
      </div>
    </div>
  );
}
