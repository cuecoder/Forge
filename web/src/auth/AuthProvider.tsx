import {
  createContext,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react'
import { useQueryClient } from '@tanstack/react-query'
import type { AuthUser, MeResponse } from '@forge/contracts'
import * as authApi from '@/api/endpoints/auth'
import * as setupApi from '@/api/endpoints/setup'
import { AUTH_LOGOUT_EVENT, refreshAccessToken } from '@/api/refresh'
import { tokenStore } from '@/api/tokenStore'

export type AuthStatus = 'booting' | 'authed' | 'anon'
export type AuthTenant = MeResponse['tenant']

export interface AuthContextValue {
  user: AuthUser | null
  tenant: AuthTenant | null
  status: AuthStatus
  needsSetup: boolean
  login: (email: string, password: string) => Promise<void>
  logout: () => Promise<void>
}

export const AuthContext = createContext<AuthContextValue | null>(null)

export function AuthProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient()
  const [user, setUser] = useState<AuthUser | null>(null)
  const [tenant, setTenant] = useState<AuthTenant | null>(null)
  const [status, setStatus] = useState<AuthStatus>('booting')
  const [needsSetup, setNeedsSetup] = useState(false)
  const bootStarted = useRef(false)

  // Boot: check setup state (unauthenticated), then try to restore the
  // session from the refresh cookie.
  useEffect(() => {
    if (bootStarted.current) return
    bootStarted.current = true

    async function boot() {
      let setupNeeded = false
      try {
        setupNeeded = (await setupApi.status()).needsSetup
      } catch {
        // Status endpoint unreachable — assume setup is done and try auth.
        setupNeeded = false
      }
      if (setupNeeded) {
        setNeedsSetup(true)
        setStatus('anon')
        return
      }
      try {
        await refreshAccessToken()
        const me = await authApi.me()
        setUser(me.user)
        setTenant(me.tenant)
        setStatus('authed')
      } catch {
        setStatus('anon')
      }
    }
    void boot()
  }, [])

  // Session expiry: the refresh helper dispatches this event whenever the
  // refresh cookie stops working. Force the app back to the anonymous state.
  useEffect(() => {
    function onForcedLogout() {
      setUser(null)
      setTenant(null)
      setStatus((prev) => (prev === 'booting' ? prev : 'anon'))
      queryClient.clear()
    }
    window.addEventListener(AUTH_LOGOUT_EVENT, onForcedLogout)
    return () => window.removeEventListener(AUTH_LOGOUT_EVENT, onForcedLogout)
  }, [queryClient])

  const login = useCallback(
    async (email: string, password: string) => {
      const res = await authApi.login({ email, password })
      tokenStore.set(res.accessToken)
      setUser(res.user)
      setNeedsSetup(false)
      setStatus('authed')
      void queryClient.invalidateQueries()
      // Hydrate tenant info in the background; the login result has none.
      void authApi
        .me()
        .then((me) => {
          setUser(me.user)
          setTenant(me.tenant)
        })
        .catch(() => {})
    },
    [queryClient],
  )

  const logout = useCallback(async () => {
    try {
      await authApi.logout()
    } catch {
      // Best effort — clear local state regardless.
    }
    tokenStore.clear()
    queryClient.clear()
    setUser(null)
    setTenant(null)
    setStatus('anon')
  }, [queryClient])

  const value = useMemo<AuthContextValue>(
    () => ({ user, tenant, status, needsSetup, login, logout }),
    [user, tenant, status, needsSetup, login, logout],
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}
