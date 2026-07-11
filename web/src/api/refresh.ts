import type { RefreshResponse } from '@forge/contracts'
import { API_BASE } from './config'
import { errorFromResponse, normalizeError } from './errors'
import { tokenStore } from './tokenStore'

/** Window event dispatched when the session can no longer be refreshed. */
export const AUTH_LOGOUT_EVENT = 'auth:logout'

let inflight: Promise<string> | null = null

/**
 * Exchange the httpOnly refresh cookie for a fresh access token.
 *
 * Single-flight: concurrent callers share one in-progress request. On failure
 * the token store is cleared and an `auth:logout` window event is dispatched
 * so the auth provider can force the app to the anonymous state.
 */
export function refreshAccessToken(): Promise<string> {
  if (!inflight) {
    inflight = performRefresh().finally(() => {
      inflight = null
    })
  }
  return inflight
}

async function performRefresh(): Promise<string> {
  try {
    let res: Response
    try {
      res = await fetch(`${API_BASE}/auth/refresh`, {
        method: 'POST',
        credentials: 'include',
        headers: { Accept: 'application/json' },
      })
    } catch (error) {
      throw normalizeError(error)
    }
    if (!res.ok) throw await errorFromResponse(res)
    const data = (await res.json()) as RefreshResponse
    tokenStore.set(data.accessToken)
    return data.accessToken
  } catch (error) {
    tokenStore.clear()
    window.dispatchEvent(new CustomEvent(AUTH_LOGOUT_EVENT))
    throw normalizeError(error)
  }
}
