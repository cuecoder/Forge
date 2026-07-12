type TokenListener = (token: string | null) => void

/**
 * Module-scoped in-memory access token store.
 *
 * The token deliberately never touches localStorage/sessionStorage — session
 * continuity across reloads comes from the httpOnly refresh cookie instead.
 */
let accessToken: string | null = null
const listeners = new Set<TokenListener>()

function notify() {
  for (const listener of listeners) listener(accessToken)
}

export const tokenStore = {
  get(): string | null {
    return accessToken
  },
  set(token: string): void {
    accessToken = token
    notify()
  },
  clear(): void {
    if (accessToken === null) return
    accessToken = null
    notify()
  },
  subscribe(listener: TokenListener): () => void {
    listeners.add(listener)
    return () => {
      listeners.delete(listener)
    }
  },
}
