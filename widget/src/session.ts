/**
 * Conversation persistence in localStorage, keyed per agent token so two
 * widgets on the same site never share history. Every access is wrapped in
 * try/catch: private browsing modes and blocked third-party storage must
 * degrade to an in-memory session, never throw.
 */

export interface StoredMessage {
  role: 'user' | 'assistant';
  content: string;
}

export interface StoredSession {
  conversationId: string | null;
  messages: StoredMessage[];
}

const MESSAGE_LIMIT = 50;

const cidKey = (token: string) => 'forge:' + token + ':cid';
const msgsKey = (token: string) => 'forge:' + token + ':msgs';

function isStoredMessage(value: unknown): value is StoredMessage {
  if (typeof value !== 'object' || value === null) return false;
  const m = value as Record<string, unknown>;
  return (
    (m.role === 'user' || m.role === 'assistant') &&
    typeof m.content === 'string'
  );
}

export function load(token: string): StoredSession {
  const session: StoredSession = { conversationId: null, messages: [] };
  try {
    session.conversationId = localStorage.getItem(cidKey(token));
    const raw = localStorage.getItem(msgsKey(token));
    if (raw) {
      const parsed: unknown = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        session.messages = parsed.filter(isStoredMessage).slice(-MESSAGE_LIMIT);
      }
    }
  } catch {
    // Storage unavailable — start fresh.
  }
  return session;
}

export function saveConversation(token: string, conversationId: string): void {
  try {
    localStorage.setItem(cidKey(token), conversationId);
  } catch {
    // Ignore — session simply won't survive a reload.
  }
}

export function saveMessages(token: string, messages: StoredMessage[]): void {
  try {
    localStorage.setItem(
      msgsKey(token),
      JSON.stringify(messages.slice(-MESSAGE_LIMIT)),
    );
  } catch {
    // Ignore — session simply won't survive a reload.
  }
}

export function reset(token: string): void {
  try {
    localStorage.removeItem(cidKey(token));
    localStorage.removeItem(msgsKey(token));
  } catch {
    // Ignore.
  }
}
