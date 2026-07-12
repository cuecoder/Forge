import '@testing-library/jest-dom/vitest'
import { randomUUID, webcrypto } from 'node:crypto'
import { afterAll, afterEach, beforeAll } from 'vitest'
import { tokenStore } from '@/api/tokenStore'
import { server } from './mswServer'

// jsdom gaps -----------------------------------------------------------------

// Some jsdom versions ship crypto without randomUUID; the app uses it for
// client-side ids (toasts, salvaged messages).
if (typeof globalThis.crypto === 'undefined') {
  Object.defineProperty(globalThis, 'crypto', { value: webcrypto })
}
if (typeof globalThis.crypto.randomUUID !== 'function') {
  Object.defineProperty(globalThis.crypto, 'randomUUID', { value: randomUUID })
}

// Radix primitives probe layout APIs jsdom does not implement.
if (typeof globalThis.ResizeObserver === 'undefined') {
  class ResizeObserverStub {
    observe() {}
    unobserve() {}
    disconnect() {}
  }
  Object.defineProperty(globalThis, 'ResizeObserver', {
    value: ResizeObserverStub,
  })
}
if (!Element.prototype.scrollIntoView) {
  Element.prototype.scrollIntoView = () => {}
}
if (!Element.prototype.hasPointerCapture) {
  Element.prototype.hasPointerCapture = () => false
}
if (typeof window.matchMedia !== 'function') {
  window.matchMedia = (query: string) =>
    ({
      matches: false,
      media: query,
      onchange: null,
      addListener: () => {},
      removeListener: () => {},
      addEventListener: () => {},
      removeEventListener: () => {},
      dispatchEvent: () => false,
    }) as MediaQueryList
}

// MSW lifecycle ---------------------------------------------------------------

beforeAll(() => server.listen({ onUnhandledRequest: 'error' }))

afterEach(() => {
  server.resetHandlers()
  // Module-scoped auth state must never leak between tests.
  tokenStore.clear()
})

afterAll(() => server.close())
