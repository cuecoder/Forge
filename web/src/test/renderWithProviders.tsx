import { render, type RenderResult } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { MemoryRouter } from 'react-router-dom'
import type { ReactElement, ReactNode } from 'react'
import { qk } from '@/api/queryKeys'
import { tokenStore } from '@/api/tokenStore'
import { AuthContext, type AuthContextValue } from '@/auth/AuthProvider'
import { ToastProvider } from '@/ui/components/Toast'
import { meResponse, ownerUser } from './fixtures'

/**
 * AuthProvider bypass: the real provider boots over the network
 * (`GET /setup/status` + `POST /auth/refresh` + `GET /auth/me`), so tests
 * provide the context value directly instead of mounting it.
 */
export function makeAuthValue(
  overrides: Partial<AuthContextValue> = {},
): AuthContextValue {
  return {
    user: ownerUser,
    tenant: meResponse.tenant,
    status: 'authed',
    needsSetup: false,
    login: async () => {},
    logout: async () => {},
    ...overrides,
  }
}

export function createTestQueryClient(): QueryClient {
  return new QueryClient({
    defaultOptions: {
      queries: { retry: false, gcTime: Infinity, staleTime: Infinity },
      mutations: { retry: false },
    },
  })
}

export interface RenderWithProvidersOptions {
  /** Initial router history entries. Defaults to ['/']. */
  initialEntries?: string[]
  /** Partial auth-context override merged over an authed owner session. */
  auth?: Partial<AuthContextValue>
  queryClient?: QueryClient
}

export type RenderWithProvidersResult = RenderResult & {
  queryClient: QueryClient
  authValue: AuthContextValue
}

/**
 * Renders UI inside the app's provider stack: QueryClient (no retries),
 * MemoryRouter, ToastProvider, and an AuthContext seeded as a signed-in
 * owner. Also seeds the query cache (`qk.auth.me`) and the token store so
 * API-calling components skip the refresh round-trip.
 */
export function renderWithProviders(
  ui: ReactElement,
  options: RenderWithProvidersOptions = {},
): RenderWithProvidersResult {
  const { initialEntries = ['/'], auth, queryClient: providedClient } = options
  const queryClient = providedClient ?? createTestQueryClient()
  const authValue = makeAuthValue(auth)

  queryClient.setQueryData(qk.auth.me, meResponse)
  tokenStore.set('test-access-token')

  function Wrapper({ children }: { children: ReactNode }) {
    return (
      <QueryClientProvider client={queryClient}>
        <AuthContext.Provider value={authValue}>
          <ToastProvider>
            <MemoryRouter initialEntries={initialEntries}>{children}</MemoryRouter>
          </ToastProvider>
        </AuthContext.Provider>
      </QueryClientProvider>
    )
  }

  return Object.assign(render(ui, { wrapper: Wrapper }), {
    queryClient,
    authValue,
  })
}
