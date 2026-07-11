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
 * Single-flight: concurrent callers share one in-progress request. When the
 * server rejects the refresh (401/403) the token store is cleared and an
 * `auth:logout` window event is dispatched so the auth provider can force the
 * app to the anonymous state; transient failures (network, 5xx) just rethrow.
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
    const apiError = normalizeError(error)
    // Only a definitive rejection ends the session; a network blip or server
    // hiccup leaves the refresh cookie intact for the next attempt.
    if (apiError.statusCode === 401 || apiError.statusCode === 403) {
      tokenStore.clear()
      window.dispatchEvent(new CustomEvent(AUTH_LOGOUT_EVENT))
    }
    throw apiError
  }
}
